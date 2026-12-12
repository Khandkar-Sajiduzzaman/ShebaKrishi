import jwt
from fastapi.testclient import TestClient

from app.config import settings
from app.deps import require_role  # noqa: F401
from app.main import app

client = TestClient(app)
AGENT, FARMER = "+8801700000002", "+8801711000101"


def login(phone):
    code = client.post("/api/v1/auth/otp/request", json={"phone": phone}).json()["demoCode"]
    return client.post("/api/v1/auth/otp/verify", json={"phone": phone, "code": code})


def test_login_returns_token_with_role_and_hub():
    r = login(AGENT)
    assert r.status_code == 200
    claims = jwt.decode(r.json()["token"], settings.jwt_secret, algorithms=["HS256"])
    assert claims["role"] == "hub_agent" and claims["hub_id"] == "H-1"
    assert r.json()["user"]["hubId"] == "H-1"


def test_me_needs_token_and_returns_role():
    assert client.get("/api/v1/me").status_code == 401
    token = login(FARMER).json()["token"]
    r = client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert r.json()["role"] == "farmer"


def test_wrong_code_five_times_locks_out_the_real_code():
    code = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    bad = "000000" if code != "000000" else "111111"
    for _ in range(5):
        assert client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": bad}).status_code == 400
    r = client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": code})
    assert r.json()["error"]["code"] == "invalid_code"


def test_code_works_once_only():
    code = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    body = {"phone": FARMER, "code": code}
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 200
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 400


def test_second_request_within_60s_is_rate_limited():
    client.post("/api/v1/auth/otp/request", json={"phone": FARMER})
    r = client.post("/api/v1/auth/otp/request", json={"phone": FARMER})
    assert r.status_code == 429 and r.json()["error"]["code"] == "otp_rate_limited"


def test_unknown_phone_looks_like_success_but_has_no_code():
    r = client.post("/api/v1/auth/otp/request", json={"phone": "+8801999999999"}).json()
    assert r["sent"] is True and "demoCode" not in r


def test_require_role_blocks_wrong_role():
    from fastapi import Depends

    @app.get("/_t/admin")
    def only_admin(_=Depends(require_role("admin"))):
        return {"ok": True}

    h = {"Authorization": f"Bearer {login(FARMER).json()['token']}"}
    assert client.get("/_t/admin", headers=h).status_code == 403
