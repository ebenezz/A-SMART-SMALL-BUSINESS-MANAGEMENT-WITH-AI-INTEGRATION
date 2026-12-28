import json
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sqlalchemy.orm import joinedload

ML_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(ML_DIR)
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
ARTIFACTS_DIR = os.path.join(ML_DIR, "artifacts")
MODEL_PATH = os.path.join(ARTIFACTS_DIR, "demand_model.joblib")
METRICS_PATH = os.path.join(ARTIFACTS_DIR, "model_metrics.json")

for p in (ROOT_DIR, BACKEND_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.database import SessionLocal
from app.models import Product, Sale
from app.seed import init_and_seed
from ml.features import FEATURE_NAMES, build_feature_vector


def _load_daily_sales(history_days: int = 60):
    init_and_seed()
    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=history_days - 1)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)
    all_dates = [start_date + timedelta(days=i) for i in range(history_days)]

    db = SessionLocal()
    try:
        products = db.query(Product).filter(Product.is_active.is_(True)).order_by(Product.id).all()
        sales = (
            db.query(Sale)
            .options(joinedload(Sale.items))
            .filter(Sale.status == "completed", Sale.created_at >= start_dt)
            .all()
        )
    finally:
        db.close()

    daily_map: Dict[int, Dict[date, float]] = defaultdict(lambda: defaultdict(float))
    for s in sales:
        s_date = s.created_at.date()
        for it in s.items:
            daily_map[it.product_id][s_date] += float(it.quantity)

    return products, all_dates, daily_map


def train_and_save(history_days: int = 60) -> Dict:
    """
    Train a RandomForestRegressor on historical daily product sales from the
    configured database (Supabase Postgres or local SQLite), evaluate on a
    7-day holdout split, and save the .joblib model + metrics.
    """
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    products, all_dates, daily_map = _load_daily_sales(history_days)

    x_train, y_train = [], []
    x_test, y_test = [], []
    baseline_preds = []

    split_idx = max(14, len(all_dates) - 7)

    for prod in products:
        pid = prod.id
        price = float(prod.selling_price)
        series = [daily_map[pid].get(d, 0.0) for d in all_dates]

        for idx in range(14, len(all_dates)):
            hist = series[:idx]
            feats = build_feature_vector(pid, price, all_dates[idx], hist)
            target = series[idx]
            if idx < split_idx:
                x_train.append(feats)
                y_train.append(target)
            else:
                x_test.append(feats)
                y_test.append(target)
                baseline_preds.append(sum(hist[-7:]) / 7.0)

    if len(x_train) < 10:
        raise RuntimeError("Not enough historical sales data to train ML model.")

    x_train_np = np.array(x_train, dtype=float)
    y_train_np = np.array(y_train, dtype=float)

    eval_model = RandomForestRegressor(n_estimators=120, max_depth=10, random_state=42)
    eval_model.fit(x_train_np, y_train_np)

    if x_test:
        preds = eval_model.predict(np.array(x_test, dtype=float))
        y_test_np = np.array(y_test, dtype=float)
        abs_err = np.abs(y_test_np - preds)
        mae = float(np.mean(abs_err))
        total_actual = float(np.sum(y_test_np))
        mape = float((np.sum(abs_err) / total_actual) * 100.0) if total_actual > 0 else 0.0
        baseline_mae = float(np.mean(np.abs(y_test_np - np.array(baseline_preds, dtype=float))))
    else:
        mae, mape, baseline_mae = 0.0, 0.0, 0.0

    x_all = np.array(x_train + x_test, dtype=float)
    y_all = np.array(y_train + y_test, dtype=float)
    final_model = RandomForestRegressor(n_estimators=120, max_depth=10, random_state=42)
    final_model.fit(x_all, y_all)

    metrics = {
        "algorithm": "RandomForestRegressor (scikit-learn)",
        "features": FEATURE_NAMES,
        "train_samples": len(x_train),
        "test_samples": len(x_test),
        "total_samples": len(x_all),
        "test_mae": round(mae, 2),
        "test_mape": round(mape, 1),
        "baseline_ma_mae": round(baseline_mae, 2),
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }

    joblib.dump({"model": final_model, "metrics": metrics}, MODEL_PATH)
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return metrics


if __name__ == "__main__":
    result = train_and_save()
    print("Model trained successfully:")
    print(json.dumps(result, indent=2))
