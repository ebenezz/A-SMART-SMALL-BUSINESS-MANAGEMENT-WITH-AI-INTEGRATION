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


def test_staff_reports_and_void_request_workflow(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")
    inv_tok = get_token(client, "manager", "manager123")
    owner_tok = get_token(client, "owner", "owner123")

    # 1. Cashier reports low stock to inventory_manager
    products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    assert len(products) > 0
    pid = products[0]["id"]

    low_res = client.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={
            "target_role": "inventory_manager",
            "report_type": "low_stock",
            "title": "Shelf almost empty",
            "message": "Only 2 units left on shelf",
            "product_id": pid,
        },
    )
    assert low_res.status_code == 201, low_res.text
    low_report_id = low_res.json()["id"]

    # Inventory manager sees it in notifications and resolves it
    notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {inv_tok}"}).json()
    assert any(n["id"] == f"report-{low_report_id}" for n in notifs["notifications"])

    ack_res = client.patch(
        f"/api/reports/{low_report_id}/status",
        headers={"Authorization": f"Bearer {inv_tok}"},
        json={"status": "resolved", "resolution_note": "Restocked shelf"},
    )
    assert ack_res.status_code == 200
    assert ack_res.json()["status"] == "resolved"

    # 2. Cashier creates a sale and requests a void from owner
    sale_res = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"payment_method": "cash", "discount": 0, "items": [{"product_id": pid, "quantity": 1}]},
    )
    assert sale_res.status_code == 201, sale_res.text
    sale_id = sale_res.json()["id"]

    void_req = client.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={
            "target_role": "owner",
            "report_type": "void_request",
            "title": f"Void {sale_res.json()['receipt_no']}",
            "message": "Customer returned item immediately",
            "sale_id": sale_id,
        },
    )
    assert void_req.status_code == 201, void_req.text
    void_report_id = void_req.json()["id"]

    # Cashier cannot approve void
    assert (
        client.patch(
            f"/api/reports/{void_report_id}/status",
            headers={"Authorization": f"Bearer {cashier_tok}"},
            json={"status": "resolved", "approve_void": True},
        ).status_code
        == 403
    )

    # Owner approves void -> sale becomes voided & report becomes resolved
    approve_res = client.patch(
        f"/api/reports/{void_report_id}/status",
        headers={"Authorization": f"Bearer {owner_tok}"},
        json={"status": "resolved", "resolution_note": "Approved", "approve_void": True},
    )
    assert approve_res.status_code == 200, approve_res.text
    assert approve_res.json()["status"] == "resolved"

    sales_after = client.get("/api/sales?limit=10", headers={"Authorization": f"Bearer {owner_tok}"}).json()
    matched = next(s for s in sales_after if s["id"] == sale_id)
    assert matched["status"] == "voided"
