import os
import sys
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def get_token(client: TestClient, username: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_financial_pnl_expenses_and_exports(client: TestClient):
    owner_tok = get_token(client, "owner", "owner123")
    manager_tok = get_token(client, "manager", "manager123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Manager & Cashier cannot access P&L
    assert client.get("/api/finance/pnl", headers={"Authorization": f"Bearer {manager_tok}"}).status_code == 403
    assert client.get("/api/finance/pnl", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403

    # Owner can view P&L
    pnl_res = client.get("/api/finance/pnl?period=monthly", headers={"Authorization": f"Bearer {owner_tok}"})
    assert pnl_res.status_code == 200, pnl_res.text
    pnl = pnl_res.json()
    assert pnl["revenue"] > 0
    assert pnl["cogs"] > 0
    assert pnl["gross_profit"] == round(pnl["revenue"] - pnl["cogs"], 2)

    # Owner logs a new expense
    exp_res = client.post(
        "/api/finance/expenses",
        headers={"Authorization": f"Bearer {owner_tok}"},
        json={"category": "utilities", "description": "Internet Fiber", "amount": 1500.0},
    )
    assert exp_res.status_code == 201

    # Exports return CSV and PDF bytes
    csv_res = client.get("/api/finance/export/csv?period=monthly", headers={"Authorization": f"Bearer {owner_tok}"})
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]

    pdf_res = client.get("/api/finance/export/pdf?period=monthly", headers={"Authorization": f"Bearer {owner_tok}"})
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF")


def test_ai_weekly_forecast_and_rbac(client: TestClient):
    owner_tok = get_token(client, "owner", "owner123")
    manager_tok = get_token(client, "manager", "manager123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Cashier blocked from forecast
    assert client.get("/api/forecast/weekly", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403

    # Inventory Manager and Owner can view weekly forecasts
    for tok in (manager_tok, owner_tok):
        res = client.get("/api/forecast/weekly", headers={"Authorization": f"Bearer {tok}"})
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["model_info"]["algorithm"] == "RandomForestRegressor (scikit-learn)"
        assert data["summary"]["total_products"] >= 16
        first = data["forecasts"][0]
        assert len(first["next_7_days"]) == 7
        assert "predicted_weekly_demand" in first
        assert "suggested_reorder_qty" in first
        assert first["urgency"] in ("reorder_now", "watch", "ok")

    # Retrain endpoint works for owner/manager and is blocked for cashier
    assert client.post("/api/forecast/retrain", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403
    retrain_res = client.post("/api/forecast/retrain", headers={"Authorization": f"Bearer {owner_tok}"})
    assert retrain_res.status_code == 200
    assert retrain_res.json()["status"] == "retrained"
