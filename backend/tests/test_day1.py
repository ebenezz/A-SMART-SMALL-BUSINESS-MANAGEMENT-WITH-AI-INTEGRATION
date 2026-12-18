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


def test_health(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_rbac_product_visibility_and_restrictions(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")
    manager_tok = get_token(client, "manager", "manager123")
    owner_tok = get_token(client, "owner", "owner123")

    # Cashier sees products without cost_price
    res_c = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"})
    assert res_c.status_code == 200
    assert len(res_c.json()) >= 16
    assert res_c.json()[0]["cost_price"] is None

    # Owner & Manager see cost_price
    res_m = client.get("/api/products", headers={"Authorization": f"Bearer {manager_tok}"})
    assert res_m.status_code == 200
    assert res_m.json()[0]["cost_price"] is not None

    # Cashier forbidden from creating products or listing users
    res_forbid = client.post(
        "/api/products",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={
            "sku": "SKU-TEST",
            "name_en": "Test",
            "name_am": "ሙከራ",
            "cost_price": 10,
            "selling_price": 15,
            "stock_qty": 5,
        },
    )
    assert res_forbid.status_code == 403

    # Manager forbidden from listing users
    res_users_m = client.get("/api/users", headers={"Authorization": f"Bearer {manager_tok}"})
    assert res_users_m.status_code == 403

    # Owner can list users
    res_users_o = client.get("/api/users", headers={"Authorization": f"Bearer {owner_tok}"})
    assert res_users_o.status_code == 200
    assert len(res_users_o.json()) >= 3


def test_pos_sale_stock_deduction_and_void(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")
    owner_tok = get_token(client, "owner", "owner123")

    products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    target = products[0]
    initial_stock = target["stock_qty"]

    # Create sale of 2 units
    sale_res = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={
            "items": [{"product_id": target["id"], "quantity": 2}],
            "payment_method": "telebirr",
            "discount": 0,
        },
    )
    assert sale_res.status_code == 201, sale_res.text
    sale_data = sale_res.json()
    assert sale_data["status"] == "completed"
    assert sale_data["total_amount"] == round(target["selling_price"] * 2, 2)

    # Verify stock deducted
    after_products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    updated = next(p for p in after_products if p["id"] == target["id"])
    assert updated["stock_qty"] == initial_stock - 2

    # Insufficient stock rejected
    bad_sale = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"items": [{"product_id": target["id"], "quantity": 999999}], "payment_method": "cash"},
    )
    assert bad_sale.status_code == 400

    # Owner voids sale -> stock restored
    void_res = client.post(
        f"/api/sales/{sale_data['id']}/void",
        headers={"Authorization": f"Bearer {owner_tok}"},
    )
    assert void_res.status_code == 200
    assert void_res.json()["status"] == "voided"

    restored_products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    restored = next(p for p in restored_products if p["id"] == target["id"])
    assert restored["stock_qty"] == initial_stock
