from datetime import date
from typing import List

FEATURE_NAMES = [
    "product_id",
    "selling_price",
    "day_of_week",
    "is_peak_day",
    "lag_1",
    "lag_7",
    "rolling_mean_7",
    "rolling_mean_14",
]


def build_feature_vector(
    product_id: int,
    selling_price: float,
    target_date: date,
    history_values: List[float],
) -> List[float]:
    """
    Build a supervised ML feature vector for predicting demand on `target_date`
    given chronological daily sales `history_values` up to `target_date - 1`.
    """
    wd = target_date.weekday()
    is_peak = 1.0 if wd in (4, 5) else 0.0  # Friday & Saturday retail peak

    lag_1 = float(history_values[-1]) if len(history_values) >= 1 else 0.0
    lag_7 = float(history_values[-7]) if len(history_values) >= 7 else lag_1

    last_7 = history_values[-7:] if history_values else [0.0]
    last_14 = history_values[-14:] if history_values else [0.0]
    rolling_7 = sum(last_7) / len(last_7)
    rolling_14 = sum(last_14) / len(last_14)

    return [
        float(product_id),
        float(selling_price),
        float(wd),
        is_peak,
        lag_1,
        lag_7,
        round(rolling_7, 4),
        round(rolling_14, 4),
    ]
