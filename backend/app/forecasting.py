import math
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
from sqlalchemy.orm import Session, joinedload

from .database import DB_PATH
from .models import Product, Sale

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from ml.features import build_feature_vector
from ml.train import MODEL_PATH, train_and_save

_cached_bundle: Optional[Dict[str, Any]] = None
_cached_forecast: Optional[Dict[str, Any]] = None


def invalidate_forecast_cache() -> None:
    """Clear cached weekly forecast so next read recomputes from fresh sales/stock."""
    global _cached_forecast
    _cached_forecast = None


def load_or_train_model() -> Dict[str, Any]:
    """Load the trained .joblib RandomForest bundle once and cache it in memory."""
    global _cached_bundle
    if _cached_bundle is None:
        if not os.path.exists(MODEL_PATH):
            train_and_save(db_path=DB_PATH)
        _cached_bundle = joblib.load(MODEL_PATH)
    return _cached_bundle


def retrain_demand_model() -> Dict[str, Any]:
    """Retrain the RandomForestRegressor on current database history and refresh caches."""
    global _cached_bundle, _cached_forecast
    metrics = train_and_save(db_path=DB_PATH)
    _cached_bundle = joblib.load(MODEL_PATH)
    _cached_forecast = None
    return metrics


def _classify_urgency(current_stock: int, predicted_weekly: int, suggested_reorder: int) -> str:
    if current_stock < predicted_weekly:
        return "reorder_now"
    if suggested_reorder > 0:
        return "watch"
    return "ok"


def _run_batched_backtest(
    rf_model: Any,
    products: List[Product],
    all_dates: List[date],
    prod_histories: Dict[int, List[float]],
    prod_non_zero: Dict[int, int],
) -> Tuple[Dict[int, List[float]], Dict[int, List[float]]]:
    bt_features: List[List[float]] = []
    bt_meta: List[Tuple[int, float]] = []

    for prod in products:
        hist = prod_histories[prod.id]
        if prod_non_zero[prod.id] >= 3 and len(hist) >= 21:
            for offset in range(7, 0, -1):
                idx = len(all_dates) - offset
                bt_features.append(build_feature_vector(prod.id, prod.selling_price, all_dates[idx], hist[:idx]))
                bt_meta.append((prod.id, hist[idx]))

    errors_by_prod: Dict[int, List[float]] = defaultdict(list)
    actuals_by_prod: Dict[int, List[float]] = defaultdict(list)
    if bt_features:
        bt_preds = rf_model.predict(np.array(bt_features, dtype=float))
        for (pid, actual), pred in zip(bt_meta, bt_preds):
            errors_by_prod[pid].append(abs(actual - max(0.0, float(pred))))
            actuals_by_prod[pid].append(actual)

    return errors_by_prod, actuals_by_prod


def _run_batched_7d_forecast(
    rf_model: Any,
    products: List[Product],
    today: date,
    prod_histories: Dict[int, List[float]],
    prod_non_zero: Dict[int, int],
) -> Dict[int, List[Dict[str, Any]]]:
    ml_prods = [p for p in products if prod_non_zero[p.id] >= 3]
    rolling_map: Dict[int, List[float]] = {p.id: list(prod_histories[p.id]) for p in ml_prods}
    preds_by_prod: Dict[int, List[Dict[str, Any]]] = defaultdict(list)

    if not ml_prods:
        return preds_by_prod

    for step in range(1, 8):
        target_d = today + timedelta(days=step)
        step_feats = [
            build_feature_vector(p.id, p.selling_price, target_d, rolling_map[p.id])
            for p in ml_prods
        ]
        step_preds = rf_model.predict(np.array(step_feats, dtype=float))
        for p, raw_pred in zip(ml_prods, step_preds):
            pred = max(0.0, float(raw_pred))
            preds_by_prod[p.id].append({"date": target_d.isoformat(), "predicted": round(pred, 2)})
            rolling_map[p.id].append(pred)

    return preds_by_prod


def _compute_error_metrics(errs: List[float], acts: List[float]) -> Tuple[float, float]:
    if not errs:
        return 0.0, 0.0
    mae = round(sum(errs) / len(errs), 2)
    total_act = sum(acts)
    mape = round((sum(errs) / total_act) * 100.0, 1) if total_act > 0 else 0.0
    return mae, mape


def generate_weekly_forecasts(db: Session, history_days: int = 60) -> Dict[str, Any]:
    """
    Predict next 7 days' demand per product using batched RandomForestRegressor
    inference (8 batched calls total), with an in-memory cache invalidated on
    new sales, voids, stock-in, or retrain.
    """
    global _cached_forecast
    if _cached_forecast is not None:
        return _cached_forecast

    bundle = load_or_train_model()
    rf_model = bundle["model"]
    model_metrics = bundle["metrics"]

    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=history_days - 1)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)

    products = db.query(Product).filter(Product.is_active.is_(True)).order_by(Product.id).all()
    sales = (
        db.query(Sale)
        .options(joinedload(Sale.items))
        .filter(Sale.status == "completed", Sale.created_at >= start_dt)
        .all()
    )

    daily_qty: Dict[int, Dict[date, float]] = defaultdict(lambda: defaultdict(float))
    for s in sales:
        s_date = s.created_at.date()
        for it in s.items:
            daily_qty[it.product_id][s_date] += it.quantity

    all_dates = [start_date + timedelta(days=i) for i in range(history_days)]
    prod_histories = {p.id: [float(daily_qty[p.id].get(d, 0.0)) for d in all_dates] for p in products}
    prod_non_zero = {p.id: sum(1 for v in prod_histories[p.id] if v > 0) for p in products}

    bt_errors, bt_actuals = _run_batched_backtest(rf_model, products, all_dates, prod_histories, prod_non_zero)
    ml_preds = _run_batched_7d_forecast(rf_model, products, today, prod_histories, prod_non_zero)

    items_out: List[Dict[str, Any]] = []
    mae_list: List[float] = []
    mape_list: List[float] = []

    for prod in products:
        hist = prod_histories[prod.id]
        if prod_non_zero[prod.id] < 3:
            method = "cold_start_ma"
            avg = sum(hist[-7:]) / 7.0
            forecast_7: List[Dict[str, Any]] = [
                {"date": (today + timedelta(days=i)).isoformat(), "predicted": round(avg, 2)}
                for i in range(1, 8)
            ]
        else:
            method = "random_forest_ml"
            forecast_7 = ml_preds[prod.id]

        mae, mape = _compute_error_metrics(bt_errors.get(prod.id, []), bt_actuals.get(prod.id, []))
        mae_list.append(mae)
        if mape > 0:
            mape_list.append(mape)

        predicted_weekly = math.ceil(sum(float(d["predicted"]) for d in forecast_7))
        safety_stock = max(prod.min_stock_threshold, math.ceil(predicted_weekly * 0.25))
        suggested_reorder = max(0, predicted_weekly + safety_stock - prod.stock_qty)
        urgency = _classify_urgency(prod.stock_qty, predicted_weekly, suggested_reorder)

        recent_14 = [{"date": d.isoformat(), "actual": int(v)} for d, v in zip(all_dates[-14:], hist[-14:])]
        items_out.append(
            {
                "product_id": prod.id,
                "sku": prod.sku,
                "name_en": prod.name_en,
                "name_am": prod.name_am,
                "unit": prod.unit,
                "current_stock": prod.stock_qty,
                "min_stock_threshold": prod.min_stock_threshold,
                "predicted_weekly_demand": predicted_weekly,
                "safety_stock": safety_stock,
                "suggested_reorder_qty": suggested_reorder,
                "urgency": urgency,
                "method": method,
                "mae": mae,
                "mape": mape,
                "recent_14_days": recent_14,
                "next_7_days": forecast_7,
            }
        )

    urgency_rank = {"reorder_now": 0, "watch": 1, "ok": 2}
    items_out.sort(key=lambda item: (urgency_rank[str(item["urgency"])], -int(item["suggested_reorder_qty"])))

    _cached_forecast = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_info": model_metrics,
        "summary": {
            "total_products": len(items_out),
            "reorder_now_count": sum(1 for x in items_out if x["urgency"] == "reorder_now"),
            "watch_count": sum(1 for x in items_out if x["urgency"] == "watch"),
            "avg_mae": round(sum(mae_list) / max(1, len(mae_list)), 2),
            "avg_mape": round(sum(mape_list) / max(1, len(mape_list)), 1),
        },
        "forecasts": items_out,
    }
    return _cached_forecast
