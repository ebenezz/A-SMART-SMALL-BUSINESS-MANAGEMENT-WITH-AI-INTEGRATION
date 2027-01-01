import math
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
from sklearn.base import clone
from sqlalchemy.orm import Session, joinedload

from .models import BusinessSettings, Product, Sale

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from ml.features import build_feature_vector
from ml.train import MODEL_PATH, train_and_save

AVERAGE_WINDOW = 28
BACKTEST_WEEKS = 4

_cached_bundle: Optional[Dict[str, Any]] = None
_cached_forecast: Optional[Dict[str, Any]] = None
# Which method wins only changes slowly, so it is re-checked once a day, not after every sale.
_cached_choice: Optional[Tuple[date, Dict[str, Any]]] = None


def invalidate_forecast_cache() -> None:
    """Clear cached weekly forecast so next read recomputes from fresh sales/stock."""
    global _cached_forecast
    _cached_forecast = None


def load_or_train_model() -> Dict[str, Any]:
    """Load the trained .joblib RandomForest bundle once and cache it in memory."""
    global _cached_bundle
    if _cached_bundle is None:
        if not os.path.exists(MODEL_PATH):
            train_and_save()
        _cached_bundle = joblib.load(MODEL_PATH)
    return _cached_bundle


def retrain_demand_model() -> Dict[str, Any]:
    """Retrain the RandomForestRegressor on current database history and refresh caches."""
    global _cached_bundle, _cached_forecast, _cached_choice
    metrics = train_and_save()
    _cached_bundle = joblib.load(MODEL_PATH)
    _cached_forecast = None
    _cached_choice = None
    return metrics


def _classify_urgency(current_stock: int, predicted_weekly: int, suggested_reorder: int) -> str:
    if current_stock < predicted_weekly:
        return "reorder_now"
    if suggested_reorder > 0:
        return "watch"
    return "ok"


def _average_daily(history: List[float]) -> float:
    """Average daily sales over the recent window, ignoring the days before the first sale."""
    first_sale = next((i for i, v in enumerate(history) if v > 0), None)
    if first_sale is None:
        return 0.0
    days = min(AVERAGE_WINDOW, max(7, len(history) - first_sale))
    return sum(history[-days:]) / days


def _choose_method(
    rf_model: Any,
    products: List[Product],
    all_dates: List[date],
    prod_histories: Dict[int, List[float]],
) -> Dict[str, Any]:
    """
    Score the random forest and the plain average on each of the last few weeks,
    using only the sales that came before that week, and keep whichever is closer.
    """
    errors: Dict[str, Dict[int, List[float]]] = {"average": defaultdict(list), "random_forest": defaultdict(list)}

    for weeks_back in range(BACKTEST_WEEKS, 0, -1):
        start = len(all_dates) - 7 * weeks_back
        past = {p.id: prod_histories[p.id][:start] for p in products}
        rows, targets = [], []
        for p in products:
            for i in range(14, start):
                rows.append(build_feature_vector(p.id, p.selling_price, all_dates[i], past[p.id][:i]))
                targets.append(past[p.id][i])
        tested = [p for p in products if sum(1 for v in past[p.id] if v > 0) >= 3]
        if not rows or not tested:
            continue

        # a fresh copy of the model that has never seen the week being scored
        trial = clone(rf_model).fit(np.array(rows, dtype=float), np.array(targets, dtype=float))
        rolling = {p.id: list(past[p.id]) for p in tested}
        for step in range(7):
            preds = trial.predict(np.array(
                [build_feature_vector(p.id, p.selling_price, all_dates[start + step], rolling[p.id]) for p in tested],
                dtype=float,
            ))
            for p, pred in zip(tested, preds):
                rolling[p.id].append(max(0.0, float(pred)))

        for p in tested:
            actual = sum(prod_histories[p.id][start:start + 7])
            errors["average"][p.id].append(abs(actual - 7 * _average_daily(past[p.id])))
            errors["random_forest"][p.id].append(abs(actual - sum(rolling[p.id][start:])))

    overall: Dict[str, Optional[float]] = {}
    for name, by_product in errors.items():
        values = [e for product_errors in by_product.values() for e in product_errors]
        overall[name] = round(sum(values) / len(values), 2) if values else None

    rf_error, avg_error = overall["random_forest"], overall["average"]
    method = "random_forest" if rf_error is not None and avg_error is not None and rf_error < avg_error else "average"
    misses = {pid: round(sum(e) / len(e), 1) for pid, e in errors[method].items()}
    return {"method": method, "weekly_error": overall, "misses": misses}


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
        target_d = today + timedelta(days=step - 1)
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


def generate_weekly_forecasts(db: Session, history_days: int = 60) -> Dict[str, Any]:
    """
    Predict the next 7 days' demand per product (today included) with whichever
    method has been closer lately, cached until sales, stock or settings change.
    """
    global _cached_forecast, _cached_choice
    if _cached_forecast is not None:
        return _cached_forecast

    bundle = load_or_train_model()
    rf_model = bundle["model"]
    model_metrics = bundle["metrics"]

    today = datetime.now(timezone.utc).date()
    # history stops at yesterday: today is still in progress
    start_date = today - timedelta(days=history_days)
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

    if _cached_choice is None or _cached_choice[0] != today:
        _cached_choice = (today, _choose_method(rf_model, products, all_dates, prod_histories))
    choice = _cached_choice[1]
    use_forest = choice["method"] == "random_forest"
    ml_preds = _run_batched_7d_forecast(rf_model, products, today, prod_histories, prod_non_zero) if use_forest else {}

    settings = db.query(BusinessSettings).filter(BusinessSettings.id == 1).first()
    safety_pct = settings.default_safety_pct if settings else 25

    items_out: List[Dict[str, Any]] = []

    for prod in products:
        hist = prod_histories[prod.id]
        if use_forest and prod_non_zero[prod.id] >= 3:
            method = "random_forest"
            forecast_7 = ml_preds[prod.id]
        else:
            method = "average"
            avg = _average_daily(hist)
            forecast_7 = [
                {"date": (today + timedelta(days=i)).isoformat(), "predicted": round(avg, 2)}
                for i in range(7)
            ]

        predicted_weekly = math.ceil(sum(float(d["predicted"]) for d in forecast_7))
        safety_stock = max(prod.min_stock_threshold, math.ceil(predicted_weekly * safety_pct / 100))
        suggested_reorder = max(0, predicted_weekly + safety_stock - prod.stock_qty)
        urgency = _classify_urgency(prod.stock_qty, predicted_weekly, suggested_reorder)

        daily_rate = sum(float(d["predicted"]) for d in forecast_7) / 7
        days_of_stock = int(prod.stock_qty / daily_rate) if daily_rate > 0 else None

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
                "days_of_stock": days_of_stock,
                "typical_weekly_miss": choice["misses"].get(prod.id),
                "recent_14_days": recent_14,
                "next_7_days": forecast_7,
            }
        )

    urgency_rank = {"reorder_now": 0, "watch": 1, "ok": 2}
    items_out.sort(key=lambda item: (urgency_rank[str(item["urgency"])], -int(item["suggested_reorder_qty"])))

    _cached_forecast = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_info": {**model_metrics, "method": choice["method"], "weekly_error": choice["weekly_error"]},
        "summary": {
            "total_products": len(items_out),
            "reorder_now_count": sum(1 for x in items_out if x["urgency"] == "reorder_now"),
            "watch_count": sum(1 for x in items_out if x["urgency"] == "watch"),
            "typical_weekly_miss": choice["weekly_error"][choice["method"]],
        },
        "forecasts": items_out,
    }
    return _cached_forecast
