import argparse
import json
import os
import sqlite3
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Tuple

import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor

ML_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(ML_DIR)
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
DEFAULT_DB_PATH = os.path.join(BACKEND_DIR, "smart_business.db")
ARTIFACTS_DIR = os.path.join(ML_DIR, "artifacts")
MODEL_PATH = os.path.join(ARTIFACTS_DIR, "demand_model.joblib")
METRICS_PATH = os.path.join(ARTIFACTS_DIR, "model_metrics.json")

for p in (ROOT_DIR, BACKEND_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.seed import init_and_seed
from ml.features import FEATURE_NAMES, build_feature_vector


def _ensure_db_seeded(db_path: str) -> None:
    if not os.path.exists(db_path):
        init_and_seed()
        return
    conn = sqlite3.connect(db_path)
    try:
        has_products = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='products'"
        ).fetchone()
    finally:
        conn.close()
    if not has_products:
        init_and_seed()


def _load_daily_sales_from_sqlite(db_path: str, history_days: int = 60):
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        products = conn.execute(
            "SELECT id, selling_price FROM products WHERE is_active = 1 ORDER BY id"
        ).fetchall()
        rows = conn.execute(
            """
            SELECT si.product_id, DATE(s.created_at) AS sale_date, SUM(si.quantity) AS qty
            FROM sale_items si
            JOIN sales s ON s.id = si.sale_id
            WHERE s.status = 'completed'
            GROUP BY si.product_id, DATE(s.created_at)
            """
        ).fetchall()
    finally:
        conn.close()

    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=history_days - 1)
    all_dates = [start_date + timedelta(days=i) for i in range(history_days)]

    daily_map: Dict[int, Dict[date, float]] = defaultdict(lambda: defaultdict(float))
    for r in rows:
        d = date.fromisoformat(r["sale_date"])
        daily_map[r["product_id"]][d] += float(r["qty"])

    return products, all_dates, daily_map


def train_and_save(db_path: str = DEFAULT_DB_PATH, history_days: int = 60) -> Dict:
    """
    Train a RandomForestRegressor on historical daily product sales,
    evaluate on a 7-day holdout split, and save the .joblib model + metrics.
    """
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    if db_path == DEFAULT_DB_PATH:
        _ensure_db_seeded(db_path)
    products, all_dates, daily_map = _load_daily_sales_from_sqlite(db_path, history_days)

    x_train, y_train = [], []
    x_test, y_test = [], []
    baseline_preds = []

    split_idx = max(14, len(all_dates) - 7)

    for prod in products:
        pid = prod["id"]
        price = float(prod["selling_price"])
        series = [daily_map[pid].get(d, 0.0) for d in all_dates]

        # Build lagged supervised samples starting at day index 14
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

    # Evaluate on 7-day holdout test split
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

    # Refit final production model on all available samples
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
    parser = argparse.ArgumentParser(description="Train demand forecasting RandomForest model")
    parser.add_argument("--db", default=DEFAULT_DB_PATH, help="Path to SQLite database")
    args = parser.parse_args()
    result = train_and_save(db_path=args.db)
    print("Model trained successfully:")
    print(json.dumps(result, indent=2))
