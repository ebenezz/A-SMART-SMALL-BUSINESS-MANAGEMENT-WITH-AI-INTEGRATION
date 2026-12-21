import math
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Tuple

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


def load_or_train_model():
    """Load the trained .joblib RandomForest bundle, or train it if missing."""
    if not os.path.exists(MODEL_PATH):
        train_and_save(db_path=DB_PATH)
    return joblib.load(MODEL_PATH)


def retrain_demand_model() -> Dict:
    """Retrain the RandomForestRegressor on current database history and return metrics."""
    return train_and_save(db_path=DB_PATH)


def _backtest_product(
    rf_model,
    prod: Product,
    all_dates: List[date],
    history_values: List[float],
    non_zero_days: int,
) -> Tuple[float, float]:
    """Evaluate MAE and MAPE over the last 7 historical days for a single product."""
    if non_zero_days < 3 or len(history_values) < 21:
        return 0.0, 0.0

    bt_errors = []
    bt_actuals = []
    for offset in range(7, 0, -1):
        idx = len(all_dates) - offset
        feats = build_feature_vector(prod.id, prod.selling_price, all_dates[idx], history_values[:idx])
        pred = max(0.0, float(rf_model.predict(np.array([feats], dtype=float))[0]))
        actual = history_values[idx]
        bt_errors.append(abs(actual - pred))
        bt_actuals.append(actual)

    mae = round(sum(bt_errors) / 7.0, 2)
    total_act = sum(bt_actuals)
    mape = round((sum(bt_errors) / total_act) * 100.0, 1) if total_act > 0 else 0.0
    return mae, mape


def _forecast_product_7_days(
    rf_model,
    prod: Product,
    today: date,
    history_values: List[float],
    non_zero_days: int,
) -> Tuple[List[Dict], str]:
    """Predict next 7 days using RandomForestRegressor or cold-start moving average."""
    if non_zero_days < 3:
        avg = sum(history_values[-7:]) / 7.0
        preds = [
            {"date": (today + timedelta(days=i)).isoformat(), "predicted": round(avg, 2)}
            for i in range(1, 8)
        ]
        return preds, "cold_start_ma"

    preds = []
    rolling_hist = list(history_values)
    for i in range(1, 8):
        target_d = today + timedelta(days=i)
        feats = build_feature_vector(prod.id, prod.selling_price, target_d, rolling_hist)
        pred = max(0.0, float(rf_model.predict(np.array([feats], dtype=float))[0]))
        preds.append({"date": target_d.isoformat(), "predicted": round(pred, 2)})
        rolling_hist.append(pred)
    return preds, "random_forest_ml"


def _classify_urgency(current_stock: int, predicted_weekly: int, suggested_reorder: int) -> str:
    if current_stock < predicted_weekly:
        return "reorder_now"
    if suggested_reorder > 0:
        return "watch"
    return "ok"


def generate_weekly_forecasts(db: Session, history_days: int = 60) -> Dict:
    """
    Predict next 7 days' demand per product using the trained RandomForestRegressor
    artifact (`ml/artifacts/demand_model.joblib`), with a Moving Average fallback
    for brand-new cold-start products (< 3 non-zero sale days).
    """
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
    items_out: List[Dict[str, Any]] = []
    mae_list: List[float] = []
    mape_list: List[float] = []

    for prod in products:
        prod_map = daily_qty[prod.id]
        history_values = [float(prod_map.get(d, 0.0)) for d in all_dates]
        non_zero_days = sum(1 for v in history_values if v > 0)

        mae, mape = _backtest_product(rf_model, prod, all_dates, history_values, non_zero_days)
        mae_list.append(mae)
        if mape > 0:
            mape_list.append(mape)

        forecast_7, method = _forecast_product_7_days(rf_model, prod, today, history_values, non_zero_days)
        predicted_weekly = math.ceil(sum(d["predicted"] for d in forecast_7))
        safety_stock = max(prod.min_stock_threshold, math.ceil(predicted_weekly * 0.25))
        suggested_reorder = max(0, predicted_weekly + safety_stock - prod.stock_qty)
        urgency = _classify_urgency(prod.stock_qty, predicted_weekly, suggested_reorder)

        recent_14 = [
            {"date": d.isoformat(), "actual": int(v)}
            for d, v in zip(all_dates[-14:], history_values[-14:])
        ]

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

    def _sort_key(item: Dict[str, Any]) -> Tuple[int, int]:
        return (urgency_rank[str(item["urgency"])], -int(item["suggested_reorder_qty"]))

    items_out.sort(key=_sort_key)

    return {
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
