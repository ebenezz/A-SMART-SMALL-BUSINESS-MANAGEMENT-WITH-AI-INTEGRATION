import math
import os
import sys

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.forecasting import _average_daily
from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _owner(client: TestClient) -> dict:
    res = client.post("/api/auth/login", json={"username": "owner", "password": "owner123"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_average_ignores_days_before_first_sale():
    assert _average_daily([0.0] * 60) == 0.0
    # on sale for a week: averaged over that week, not over the whole month
    assert _average_daily([0.0] * 53 + [7.0] * 7) == 7.0


def test_safety_stock_setting_changes_forecast(client: TestClient):
    headers = _owner(client)
    original = client.get("/api/settings", headers=headers).json()["default_safety_pct"]
    try:
        for pct in (25, 100):
            assert client.patch("/api/settings", headers=headers, json={"default_safety_pct": pct}).status_code == 200
            rows = client.get("/api/forecast/weekly", headers=headers).json()["forecasts"]
            thresholds = {p["id"]: p["min_stock_threshold"] for p in client.get("/api/products", headers=headers).json()}
            for row in rows:
                expected = max(thresholds[row["product_id"]], math.ceil(row["predicted_weekly_demand"] * pct / 100))
                assert row["safety_stock"] == expected
    finally:
        client.patch("/api/settings", headers=headers, json={"default_safety_pct": original})


def test_uses_the_closer_method_and_says_when_stock_runs_out(client: TestClient):
    data = client.get("/api/forecast/weekly", headers=_owner(client)).json()
    errors = data["model_info"]["weekly_error"]
    method = data["model_info"]["method"]
    assert errors[method] == min(errors.values())
    assert data["summary"]["typical_weekly_miss"] == errors[method]
    for row in data["forecasts"]:
        assert row["method"] in (method, "average")
        if row["days_of_stock"] is not None:
            assert row["days_of_stock"] >= 0
