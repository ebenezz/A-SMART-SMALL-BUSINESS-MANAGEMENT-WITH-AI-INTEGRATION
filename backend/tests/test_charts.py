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


def _headers(client: TestClient, username: str) -> dict:
    res = client.post("/api/auth/login", json={"username": username, "password": f"{username}123"})
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_each_role_gets_only_its_own_charts(client: TestClient):
    owner = client.get("/api/dashboard/charts", headers=_headers(client, "owner")).json()
    assert len(owner["daily"]) == 30 and owner["by_category"] and owner["by_hour"]

    manager = client.get("/api/dashboard/charts", headers=_headers(client, "manager")).json()
    assert set(manager) == {"role", "days_left", "units_by_category"}

    cashier = client.get("/api/dashboard/charts", headers=_headers(client, "cashier")).json()
    assert set(cashier) == {"role", "sales_count", "sales_total", "by_hour", "by_payment"}
    assert client.get("/api/dashboard/charts").status_code in (401, 403)


def test_cashier_counts_only_their_own_sales(client: TestClient):
    cashier, owner = _headers(client, "cashier"), _headers(client, "owner")
    before = client.get("/api/dashboard/charts", headers=cashier).json()
    product = client.get("/api/products", headers=owner).json()[0]
    body = {"items": [{"product_id": product["id"], "quantity": 1}], "payment_method": "cash", "discount": 0}
    assert client.post("/api/sales", headers=owner, json=body).status_code in (200, 201)
    assert client.get("/api/dashboard/charts", headers=cashier).json()["sales_count"] == before["sales_count"]
    assert client.post("/api/sales", headers=cashier, json=body).status_code in (200, 201)
    after = client.get("/api/dashboard/charts", headers=cashier).json()
    assert after["sales_count"] == before["sales_count"] + 1
    assert after["sales_total"] == before["sales_total"] + product["selling_price"]
