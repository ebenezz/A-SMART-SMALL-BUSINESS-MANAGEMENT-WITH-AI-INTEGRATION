import math
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Tuple
from sqlalchemy.orm import Session, joinedload
from .models import Product, Sale, SaleItem


def _exponential_smoothing_seasonal(
    series: List[Tuple[date, float]], horizon: int = 7
) -> Tuple[List[float], str]:
    """
    Predict next `horizon` days using Exponential Smoothing (alpha=0.35)
    combined with day-of-week seasonality indices.
    Falls back to simple moving average when < 14 days of history exist.
    """
    values = [v for _, v in series]
    non_zero_days = sum(1 for v in values if v > 0)

    if len(series) < 14 or non_zero_days < 3:
        recent = values[-7:] if values else [0.0]
        avg = sum(recent) / max(1, len(recent))
        return [round(avg, 2) for _ in range(horizon)], "cold_start_ma"

    # Compute day-of-week multiplicative seasonality indices
    overall_mean = sum(values) / len(values)
    weekday_buckets: Dict[int, List[float]] = defaultdict(list)
    for d, v in series:
        weekday_buckets[d.weekday()].append(v)

    seasonal_idx: Dict[int, float] = {}
    for wd in range(7):
        if overall_mean > 0 and weekday_buckets[wd]:
            raw_idx = (sum(weekday_buckets[wd]) / len(weekday_buckets[wd])) / overall_mean
            seasonal_idx[wd] = max(0.5, min(1.8, raw_idx))
        else:
            seasonal_idx[wd] = 1.0

    # Deseasonalized exponential smoothing
    alpha = 0.35
    level = values[0] / seasonal_idx[series[0][0].weekday()]
    for d, v in series[1:]:
        deseasoned = v / seasonal_idx[d.weekday()]
        level = alpha * deseasoned + (1.0 - alpha) * level

    last_date = series[-1][0]
    preds: List[float] = []
    for step in range(1, horizon + 1):
        target_wd = (last_date + timedelta(days=step)).weekday()
        preds.append(round(max(0.0, level * seasonal_idx[target_wd]), 2))

    return preds, "seasonal_es"


def generate_weekly_forecasts(db: Session, history_days: int = 60) -> Dict:
    """
    Compute next-7-day demand forecasts, reorder quantities, and backtest MAE/MAPE
    for all active products.
    """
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
    items_out = []
    mae_list = []
    mape_list = []

    for prod in products:
        prod_map = daily_qty[prod.id]
        series = [(d, prod_map.get(d, 0.0)) for d in all_dates]

        # Backtest on last 7 days if we have >= 21 days
        if len(series) >= 21:
            train_series = series[:-7]
            test_actual = [v for _, v in series[-7:]]
            bt_preds, _ = _exponential_smoothing_seasonal(train_series, horizon=7)
            abs_errors = [abs(a - p) for a, p in zip(test_actual, bt_preds)]
            mae = round(sum(abs_errors) / 7.0, 2)
            total_actual = sum(test_actual)
            mape = round((sum(abs_errors) / total_actual) * 100.0, 1) if total_actual > 0 else 0.0
        else:
            mae = 0.0
            mape = 0.0

        mae_list.append(mae)
        if mape > 0:
            mape_list.append(mape)

        next_7_preds, method = _exponential_smoothing_seasonal(series, horizon=7)
        predicted_weekly = int(math.ceil(sum(next_7_preds)))
        safety_stock = max(prod.min_stock_threshold, int(math.ceil(predicted_weekly * 0.25)))
        suggested_reorder = max(0, predicted_weekly + safety_stock - prod.stock_qty)

        if prod.stock_qty < predicted_weekly:
            urgency = "reorder_now"
        elif suggested_reorder > 0:
            urgency = "watch"
        else:
            urgency = "ok"

        recent_14 = [{"date": d.isoformat(), "actual": int(v)} for d, v in series[-14:]]
        forecast_7 = [
            {"date": (today + timedelta(days=i + 1)).isoformat(), "predicted": next_7_preds[i]}
            for i in range(7)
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

    # Sort urgent reorders first
    urgency_rank = {"reorder_now": 0, "watch": 1, "ok": 2}
    items_out.sort(key=lambda x: (urgency_rank[x["urgency"]], -x["suggested_reorder_qty"]))

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "total_products": len(items_out),
            "reorder_now_count": sum(1 for x in items_out if x["urgency"] == "reorder_now"),
            "watch_count": sum(1 for x in items_out if x["urgency"] == "watch"),
            "avg_mae": round(sum(mae_list) / max(1, len(mae_list)), 2),
            "avg_mape": round(sum(mape_list) / max(1, len(mape_list)), 1),
        },
        "forecasts": items_out,
    }
