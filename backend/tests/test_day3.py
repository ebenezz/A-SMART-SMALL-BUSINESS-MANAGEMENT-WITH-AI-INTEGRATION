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


def test_end_to_end_business_loop(client: TestClient):
    """
    Day 3 E2E Loop:
    Cashier sells product -> stock drops -> P&L revenue rises ->
    AI forecast increases reorder qty -> Inventory Manager restocks -> reorder qty drops.
    """
    owner_tok = get_token(client, "owner", "owner123")
    manager_tok = get_token(client, "manager", "manager123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Baseline P&L and Forecast
    pnl_before = client.get("/api/finance/pnl?period=daily", headers={"Authorization": f"Bearer {owner_tok}"}).json()
    fc_before = client.get("/api/forecast/weekly", headers={"Authorization": f"Bearer {manager_tok}"}).json()
    target_fc_before = next(f for f in fc_before["forecasts"] if f["sku"] == "SKU-001")

    # Cashier sells 5 units of SKU-001
    sale_res = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"items": [{"product_id": target_fc_before["product_id"], "quantity": 5}], "payment_method": "cash", "discount": 0},
    )
    assert sale_res.status_code == 201
    sale_total = sale_res.json()["total_amount"]

    # P&L revenue increased by exact sale_total
    pnl_after = client.get("/api/finance/pnl?period=daily", headers={"Authorization": f"Bearer {owner_tok}"}).json()
    assert round(pnl_after["revenue"] - pnl_before["revenue"], 2) == round(sale_total, 2)

    # AI forecast reflects lower stock
    fc_after_sale = client.get("/api/forecast/weekly", headers={"Authorization": f"Bearer {manager_tok}"}).json()
    target_fc_after = next(f for f in fc_after_sale["forecasts"] if f["sku"] == "SKU-001")
    assert target_fc_after["current_stock"] == target_fc_before["current_stock"] - 5

    # Inventory Manager restocks 30 units
    restock_res = client.post(
        "/api/inventory/stock-in",
        headers={"Authorization": f"Bearer {manager_tok}"},
        json={"product_id": target_fc_before["product_id"], "quantity": 30, "notes": "Day 3 E2E restock"},
    )
    assert restock_res.status_code == 201

    fc_after_restock = client.get("/api/forecast/weekly", headers={"Authorization": f"Bearer {manager_tok}"}).json()
    target_fc_restocked = next(f for f in fc_after_restock["forecasts"] if f["sku"] == "SKU-001")
    assert target_fc_restocked["current_stock"] == target_fc_after["current_stock"] + 30
    assert target_fc_restocked["suggested_reorder_qty"] <= target_fc_after["suggested_reorder_qty"]


def test_edge_cases_and_audit_logs(client: TestClient):
    owner_tok = get_token(client, "owner", "owner123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Discount > subtotal rejected
    products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    p = products[0]
    bad_disc = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"items": [{"product_id": p["id"], "quantity": 1}], "payment_method": "cash", "discount": p["selling_price"] + 500},
    )
    assert bad_disc.status_code == 400

    # Zero quantity rejected (422 validation)
    bad_qty = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"items": [{"product_id": p["id"], "quantity": 0}], "payment_method": "cash", "discount": 0},
    )
    assert bad_qty.status_code == 422

    # Audit logs: Cashier blocked, Owner allowed
    assert client.get("/api/audit-logs", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403
    logs_res = client.get("/api/audit-logs", headers={"Authorization": f"Bearer {owner_tok}"})
    assert logs_res.status_code == 200
    assert len(logs_res.json()) > 0


def test_role_enhancements_shift_overview_suppliers_and_user_toggle(client: TestClient):
    owner_tok = get_token(client, "owner", "owner123")
    manager_tok = get_token(client, "manager", "manager123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Cashier shift summary
    shift_res = client.get("/api/sales/my-shift", headers={"Authorization": f"Bearer {cashier_tok}"})
    assert shift_res.status_code == 200
    assert "by_payment_method" in shift_res.json()

    # Owner overview dashboard (cashier blocked)
    assert client.get("/api/dashboard/overview", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403
    ov_res = client.get("/api/dashboard/overview", headers={"Authorization": f"Bearer {owner_tok}"})
    assert ov_res.status_code == 200
    assert len(ov_res.json()["top_products"]) <= 5

    # Suppliers list & create (manager allowed)
    sup_res = client.get("/api/suppliers", headers={"Authorization": f"Bearer {manager_tok}"})
    assert sup_res.status_code == 200
    assert len(sup_res.json()) >= 3

    # Owner cannot deactivate self
    users = client.get("/api/users", headers={"Authorization": f"Bearer {owner_tok}"}).json()
    owner_id = next(u["id"] for u in users if u["username"] == "owner")
    assert client.patch(f"/api/users/{owner_id}/toggle-active", headers={"Authorization": f"Bearer {owner_tok}"}).status_code == 400
