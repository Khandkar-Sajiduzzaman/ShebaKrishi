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


def test_right_code_on_fifth_try_still_works():
    code = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    bad = "000000" if code != "000000" else "111111"
    for _ in range(4):
        client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": bad})
    assert client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": code}).status_code == 200


def test_settings_fail_closed():
    import pytest
    from pydantic import ValidationError

    from app.config import Settings
    with pytest.raises(ValidationError):
        Settings(_env_file=None, jwt_secret="short")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, jwt_secret="x" * 32, env="production", otp_demo_mode=True)
    Settings(_env_file=None, jwt_secret="x" * 32, env="production", otp_demo_mode=False)


def test_code_works_once_only():
    code = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    body = {"phone": FARMER, "code": code}
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 200
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 400


def test_second_request_within_60s_is_rate_limited():
    client.post("/api/v1/auth/otp/request", json={"phone": FARMER})
    r = client.post("/api/v1/auth/otp/request", json={"phone": FARMER})
    assert r.status_code == 429 and r.json()["error"]["code"] == "otp_rate_limited"


def test_rate_limit_answers_the_same_for_unknown_phones():
    unknown = "+8801999999999"
    for phone in (FARMER, unknown):
        client.post("/api/v1/auth/otp/request", json={"phone": phone})
        assert client.post("/api/v1/auth/otp/request", json={"phone": phone}).status_code == 429


def test_hourly_cap_per_phone(monkeypatch):
    from app import identity
    monkeypatch.setattr(identity, "RESEND_SEC", 0)
    codes = [client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).status_code
             for _ in range(identity.MAX_PER_HOUR + 1)]
    assert codes[:-1] == [200] * identity.MAX_PER_HOUR and codes[-1] == 429


def test_new_request_does_not_kill_the_earlier_code(monkeypatch):
    from app import identity
    monkeypatch.setattr(identity, "RESEND_SEC", 0)
    first = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    client.post("/api/v1/auth/otp/request", json={"phone": FARMER})  # stranger asks again
    assert client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": first}).status_code == 200


def test_deactivated_user_gets_400_not_500():
    from app import db
    from app.models import User
    code = client.post("/api/v1/auth/otp/request", json={"phone": FARMER}).json()["demoCode"]
    with db.SessionLocal() as s:
        s.query(User).filter_by(phone=FARMER).update({"active": False})
        s.commit()
    r = client.post("/api/v1/auth/otp/verify", json={"phone": FARMER, "code": code})
    assert r.status_code == 400 and r.json()["error"]["code"] == "invalid_code"


def test_token_without_exp_or_with_bad_sub_is_rejected():
    for claims in ({"sub": "1"}, {"sub": "abc", "exp": 9999999999}):
        t = jwt.encode(claims, settings.jwt_secret, algorithm="HS256")
        assert client.get("/api/v1/me", headers={"Authorization": f"Bearer {t}"}).status_code == 401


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
