import os
import sys
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.insights import slow_stock
from app.main import app
from app.models import Product


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _headers(client: TestClient, username: str) -> dict:
    res = client.post("/api/auth/login", json={"username": username, "password": f"{username}123"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_only_the_owner_sees_insights(client: TestClient):
    for user in ("cashier", "manager"):
        assert client.get("/api/insights", headers=_headers(client, user)).status_code == 403


def test_large_discount_and_unsold_product_are_flagged(client: TestClient):
    owner = _headers(client, "owner")
    product = client.get("/api/products", headers=owner).json()[0]
    sale = client.post(
        "/api/sales",
        headers=owner,
        json={"items": [{"product_id": product["id"], "quantity": 1}], "payment_method": "cash",
              "discount": round(product["selling_price"] * 0.5, 2)},
    )
    assert sale.status_code in (200, 201), sale.text
    data = client.get("/api/insights", headers=owner).json()
    assert any(r["kind"] == "discount" and r["receipt_no"] == sale.json()["receipt_no"] for r in data["unusual"])
    assert all(r["value"] > 0 for r in data["slow_stock"])


def test_old_product_with_no_sales_is_slow_stock(client: TestClient):
    db = SessionLocal()
    product = Product(sku="SLOW-TEST", name_en="Dusty Jar", name_am="Dusty Jar", cost_price=10.0,
                      selling_price=15.0, stock_qty=40, created_at=datetime.now(timezone.utc) - timedelta(days=90))
    try:
        db.add(product)
        db.commit()
        row = next(r for r in slow_stock(db) if r["product_id"] == product.id)
        assert row["value"] == 400.0 and row["days_of_stock"] is None
    finally:
        db.delete(product)
        db.commit()
        db.close()
