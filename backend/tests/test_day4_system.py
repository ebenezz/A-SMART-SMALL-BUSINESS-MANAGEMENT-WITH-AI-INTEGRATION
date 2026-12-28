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


def test_profile_change_password_and_forgot_reset(client: TestClient):
    tok = get_token(client, "cashier", "cashier123")

    # Update profile name
    prof_res = client.patch(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {tok}"},
        json={"full_name": "Dawit Tadesse Updated"},
    )
    assert prof_res.status_code == 200
    assert prof_res.json()["full_name"] == "Dawit Tadesse Updated"

    # Change password
    chg_res = client.post(
        "/api/auth/change-password",
        headers={"Authorization": f"Bearer {tok}"},
        json={"current_password": "cashier123", "new_password": "newpass123"},
    )
    assert chg_res.status_code == 200

    # Forgot password -> reset back to cashier123
    fp_res = client.post("/api/auth/forgot-password", json={"username": "cashier"})
    assert fp_res.status_code == 200
    code = fp_res.json()["demo_code"]

    rp_res = client.post(
        "/api/auth/reset-password",
        json={"username": "cashier", "code": code, "new_password": "cashier123"},
    )
    assert rp_res.status_code == 200

    # Restore original name & verify login works with cashier123
    tok2 = get_token(client, "cashier", "cashier123")
    client.patch(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {tok2}"},
        json={"full_name": "Dawit Tadesse (Cashier)"},
    )


def test_notifications_settings_and_backup(client: TestClient):
    owner_tok = get_token(client, "owner", "owner123")
    cashier_tok = get_token(client, "cashier", "cashier123")

    # Notifications endpoint
    notif_res = client.get("/api/notifications", headers={"Authorization": f"Bearer {owner_tok}"})
    assert notif_res.status_code == 200
    assert "notifications" in notif_res.json()

    # Settings: cashier cannot update, owner can
    assert (
        client.patch(
            "/api/settings",
            headers={"Authorization": f"Bearer {cashier_tok}"},
            json={"shop_name": "Blocked"},
        ).status_code
        == 403
    )
    upd_res = client.patch(
        "/api/settings",
        headers={"Authorization": f"Bearer {owner_tok}"},
        json={"shop_name": "Addis Smart Mart", "auto_lock_minutes": 15},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["shop_name"] == "Addis Smart Mart"

    # DB backup: cashier blocked, owner receives SQLite bytes
    assert client.get("/api/admin/backup-db", headers={"Authorization": f"Bearer {cashier_tok}"}).status_code == 403
    bk_res = client.get("/api/admin/backup-db", headers={"Authorization": f"Bearer {owner_tok}"})
    assert bk_res.status_code == 200
    assert bk_res.content.startswith(b"SQLite format 3")

    # Product image upload (local fallback) & extension validation
    bad_up = client.post(
        "/api/products/upload-image",
        headers={"Authorization": f"Bearer {owner_tok}"},
        files={"file": ("hack.exe", b"nope", "application/octet-stream")},
    )
    assert bad_up.status_code == 400

    good_up = client.post(
        "/api/products/upload-image",
        headers={"Authorization": f"Bearer {owner_tok}"},
        files={"file": ("test.svg", b"<svg></svg>", "image/svg+xml")},
    )
    assert good_up.status_code == 200
    assert good_up.json()["image_url"].startswith("/api/uploads/")
