"""Who may create which account: buyers themselves, hub agents by an admin, farmers by a hub agent."""
import pytest
from fastapi.testclient import TestClient

from app import identity
from app.main import app

c = TestClient(app)
OTP, NEW = "/api/v1/auth/otp", "+8801812345678"
SHOP = {"business": "Dhaka Fresh", "address": "Road 5, Dhanmondi, Dhaka", "lat": 23.746, "lng": 90.376}


def login(phone):
    code = c.post(f"{OTP}/request", json={"phone": phone}).json()["demoCode"]
    return {"Authorization": f"Bearer {c.post(f'{OTP}/verify', json={'phone': phone, 'code': code}).json()['token']}"}


def signup(phone=NEW, **over):
    code = c.post(f"{OTP}/request", json={"phone": phone, "signup": True}).json()["demoCode"]
    return c.post(f"{OTP}/register-buyer", json={"phone": phone, "code": code, **SHOP, **over})


def test_buyer_registers_and_is_logged_in():
    r = signup()
    assert r.status_code == 201 and r.json()["user"]["role"] == "buyer"
    auth = {"Authorization": f"Bearer {r.json()['token']}"}
    assert c.get("/api/v1/orders", headers=auth).json() == []
    identity._hits.clear()
    assert login(NEW)


def test_two_buyers_get_their_own_ids():
    from app.db import SessionLocal
    from app.models import Buyer
    assert signup().status_code == signup("+8801812345679").status_code == 201
    with SessionLocal() as db:
        assert {b.id for b in db.query(Buyer)} == {"B-1", "B-2", "B-3"}


def test_buyer_needs_the_code_sent_to_that_phone():
    c.post(f"{OTP}/request", json={"phone": NEW, "signup": True})
    other = c.post(f"{OTP}/request", json={"phone": "+8801812345679", "signup": True}).json()["demoCode"]
    r = c.post(f"{OTP}/register-buyer", json={"phone": NEW, "code": other, **SHOP})
    assert (r.status_code, r.json()["error"]["code"]) == (400, "invalid_code")


def test_code_works_once_and_a_known_phone_is_refused():
    code = c.post(f"{OTP}/request", json={"phone": "+8801711000101", "signup": True}).json()["demoCode"]
    body = {"phone": "+8801711000101", "code": code, **SHOP}
    assert c.post(f"{OTP}/register-buyer", json=body).json()["error"]["code"] == "phone_taken"
    assert c.post(f"{OTP}/register-buyer", json=body).json()["error"]["code"] == "invalid_code"


def test_signup_cannot_choose_a_role():
    assert signup(role="admin").json()["user"]["role"] == "buyer"


@pytest.mark.parametrize("bad", [{"lat": 48.8}, {"lng": 2.3}, {"business": "  "}, {"address": ""}])
def test_bad_buyer_details_are_refused(bad):
    assert signup(**bad).status_code == 422


def test_unknown_phone_still_gets_no_login_code():
    assert "demoCode" not in c.post(f"{OTP}/request", json={"phone": NEW}).json()


def test_admin_adds_a_hub_agent_who_sees_only_that_hub():
    admin = login("+8801700000001")
    r = c.post("/api/v1/admin/hub-agents", json={"phone": NEW, "hubId": "H-2"}, headers=admin)
    assert r.status_code == 201
    assert r.json() in c.get("/api/v1/admin/hub-agents", headers=admin).json()
    farmers = c.get("/api/v1/hubs/me/farmers", headers=login(NEW)).json()
    assert {f["village"] for f in farmers} == {"Singair"}


def test_hub_agent_needs_a_free_phone_and_a_real_hub():
    admin = login("+8801700000001")
    add = lambda **b: c.post("/api/v1/admin/hub-agents", json=b, headers=admin).json()["error"]["code"]  # noqa: E731
    assert add(phone="+8801711000101", hubId="H-1") == "phone_taken"
    assert add(phone=NEW, hubId="H-9") == "hub_not_found"


@pytest.mark.parametrize("phone", ["+8801700000002", "+8801700000004", "+8801711000101"])
def test_only_an_admin_manages_hub_agents(phone):
    auth = login(phone)
    assert c.post("/api/v1/admin/hub-agents", json={"phone": NEW, "hubId": "H-1"}, headers=auth).status_code == 403
    assert c.get("/api/v1/admin/hub-agents", headers=auth).status_code == 403
    assert c.post("/api/v1/admin/hub-agents", json={"phone": NEW, "hubId": "H-1"}).status_code == 401
