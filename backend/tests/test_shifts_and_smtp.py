import os
import sys
from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import main as main_mod
from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def get_token(client: TestClient, username: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_cashier_shift_open_and_close_reconciliation(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")
    owner_tok = get_token(client, "owner", "owner123")

    # Open shift with 500 ETB float
    open_res = client.post(
        "/api/sales/shift/open",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"opening_cash": 500.0},
    )
    assert open_res.status_code == 201, open_res.text
    assert open_res.json()["status"] == "open"
    assert open_res.json()["opening_cash"] == 500.0

    # Make a cash sale
    products = client.get("/api/products", headers={"Authorization": f"Bearer {cashier_tok}"}).json()
    pid = products[0]["id"]
    price = products[0]["selling_price"]
    sale_res = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"payment_method": "cash", "discount": 0, "items": [{"product_id": pid, "quantity": 1}]},
    )
    assert sale_res.status_code == 201, sale_res.text

    expected_cash = round(500.0 + price, 2)

    # Close shift with counted cash 10 ETB short
    close_res = client.post(
        "/api/sales/shift/close",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"closing_cash": expected_cash - 10.0, "notes": "10 ETB short"},
    )
    assert close_res.status_code == 200, close_res.text
    data = close_res.json()
    assert data["status"] == "closed"
    assert data["expected_cash"] == expected_cash
    assert data["variance"] == -10.0

    # Owner can list shifts
    shifts_res = client.get("/api/sales/shifts", headers={"Authorization": f"Bearer {owner_tok}"})
    assert shifts_res.status_code == 200
    assert len(shifts_res.json()) >= 1


def test_shift_list_is_scoped_by_role(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")
    manager_tok = get_token(client, "manager", "manager123")
    owner_tok = get_token(client, "owner", "owner123")

    open_res = client.post(
        "/api/sales/shift/open",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"opening_cash": 200.0},
    )
    assert open_res.status_code == 201, open_res.text
    shift_id = open_res.json()["id"]

    def shifts(tok: str) -> list:
        res = client.get("/api/sales/shifts", headers={"Authorization": f"Bearer {tok}"})
        assert res.status_code == 200
        return res.json()

    cashier_shifts = shifts(cashier_tok)
    mine = next(s for s in cashier_shifts if s["id"] == shift_id)
    assert len({s["cashier_id"] for s in cashier_shifts}) == 1
    assert mine["expected_cash"] == 200.0
    assert mine["opened_at"].endswith(("Z", "+00:00"))

    assert shift_id in [s["id"] for s in shifts(owner_tok)]
    assert shift_id not in [s["id"] for s in shifts(manager_tok)]

    close_res = client.post(
        "/api/sales/shift/close",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"closing_cash": 200.0},
    )
    assert close_res.status_code == 200
    assert close_res.json()["variance"] == 0


def test_smtp_otp_email_delivery_when_configured(client: TestClient):
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Save email on cashier profile
    prof_res = client.patch(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {cashier_tok}"},
        json={"full_name": "Dawit Tadesse (Cashier)", "email": "dawit.test@gmail.com"},
    )
    assert prof_res.status_code == 200
    assert prof_res.json()["email"] == "dawit.test@gmail.com"

    mock_server = MagicMock()
    with (
        patch.object(main_mod, "SMTP_HOST", "smtp.gmail.com"),
        patch.object(main_mod, "SMTP_PORT", 587),
        patch.object(main_mod, "SMTP_USER", "sender@gmail.com"),
        patch.object(main_mod, "SMTP_PASSWORD", "app-pass"),
        patch.object(main_mod, "SMTP_FROM", "sender@gmail.com"),
        patch("smtplib.SMTP") as smtp_cls,
    ):
        smtp_cls.return_value.__enter__.return_value = mock_server
        fp_res = client.post("/api/auth/forgot-password", json={"username": "cashier"})
        assert fp_res.status_code == 200, fp_res.text
        body = fp_res.json()
        assert body["status"] == "code_sent"
        assert body["sent_to"] == "da***@gmail.com"
        assert "demo_code" not in body
        mock_server.starttls.assert_called_once()
        mock_server.login.assert_called_once_with("sender@gmail.com", "app-pass")
        mock_server.send_message.assert_called_once()
