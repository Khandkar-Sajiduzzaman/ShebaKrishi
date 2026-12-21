"""Dec 14: publish, photo retake, offers, farmer and hub views, paikar quotes, crops."""
from datetime import date, timedelta

import pytest
from sqlalchemy import delete, select

from app import clock
from app.lots import grading
from tests.test_lots import ADMIN, AGENT1, AGENT2, FARMER, JPEG, client, hdr, local_store, post_lot, rows  # noqa: F401
from app import db as app_db
from app.models import (AuditLog, Farmer, Forecast, GradePrice, GradeResult, Lot, MarketPrice, PaikarQuote)

BUYER = "+8801700000004"


def cid(n):
    return f"22222222-aaaa-4bbb-8ccc-{n:012d}"


def publish(h, lot_id):
    return client.post(f"/api/v1/lots/{lot_id}/publish", headers=h)


def graded_lot(h, n=1, farmer="F-101", crop="tomato", kg="10"):
    r = post_lot(h, cid=cid(n), farmer=farmer, crop=crop, kg=kg)
    assert r.status_code == 201 and r.json()["state"] == "graded"
    return r.json()["id"]


# ---- publish -----------------------------------------------------------------
def test_publish_locks_todays_farmer_price_and_audits():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    r = publish(h, lot)
    assert r.status_code == 200
    assert r.json() == {"id": lot, "state": "listed", "status": "listed", "price": 35, "farmerPricePoisha": 3500}
    with app_db.SessionLocal() as s:  # a later price change must not touch the locked price
        s.query(GradePrice).filter_by(crop_id="tomato", grade="B").update(
            {"farmer_price_poisha": 9900, "buyer_price_poisha": 10500})
        s.commit()
    assert client.get(f"/api/v1/lots/{lot}", headers=h).json()["farmerPricePoisha"] == 3500
    assert "lot.publish" in [a.action for a in rows(AuditLog)]


def test_publish_twice_and_unpublishable_states_are_409():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    publish(h, lot)
    assert publish(h, lot).json()["error"]["code"] == "illegal_transition"


def test_publish_blurry_lot_is_409(monkeypatch):
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "photo_issue", "issue": "photo_too_blurry"})
    h = hdr(AGENT1)
    lot = post_lot(h).json()["id"]
    assert publish(h, lot).status_code == 409


def test_publish_without_any_price_is_409_no_price():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    with app_db.SessionLocal() as s:
        s.execute(delete(GradePrice))
        s.commit()
    r = publish(h, lot)
    assert r.status_code == 409 and r.json()["error"]["code"] == "no_price"
    assert rows(Lot)[0].state == "graded"


def test_old_price_is_still_used_when_it_is_the_latest_in_the_db():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    with app_db.SessionLocal() as s:
        s.execute(delete(GradePrice))
        s.add(GradePrice(crop_id="tomato", grade="B", date=clock.today() - timedelta(days=10),
                         farmer_price_poisha=3100, buyer_price_poisha=3700))
        s.commit()
    r = publish(h, lot)
    assert r.status_code == 200 and r.json()["farmerPricePoisha"] == 3100
    offers = client.get("/api/v1/offers?crop=tomato", headers=hdr(BUYER)).json()
    assert len(offers) == 1 and offers[0]["price"] == 37.0


def test_publish_uses_the_newest_price_in_the_db_whatever_its_date():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    with app_db.SessionLocal() as s:
        s.add(GradePrice(crop_id="tomato", grade="B", date=clock.today() + timedelta(days=1),
                         farmer_price_poisha=7700, buyer_price_poisha=8300))
        s.commit()
    assert publish(h, lot).json()["farmerPricePoisha"] == 7700


def test_publish_scope_and_roles():
    a1 = hdr(AGENT1)
    lot = graded_lot(a1)
    assert publish(hdr(AGENT2), lot).status_code == 403
    assert publish(hdr(FARMER), lot).status_code == 403
    assert publish(hdr(ADMIN), lot).status_code == 403
    assert client.post(f"/api/v1/lots/{lot}/publish").status_code == 401
    assert publish(a1, "L-9999").status_code == 404


# ---- photo retake ------------------------------------------------------------
def retake(h, lot_id, photo=JPEG):
    return client.post(f"/api/v1/lots/{lot_id}/photo", headers=h, files={"photo": ("p.jpg", photo, "image/jpeg")})


def test_retake_after_blurry_photo_grades_the_lot(monkeypatch):
    real = grading.grade
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "photo_issue", "issue": "photo_too_blurry"})
    h = hdr(AGENT1)
    lot = post_lot(h).json()["id"]
    monkeypatch.setattr(grading, "grade", real)
    r = retake(h, lot)
    assert r.status_code == 200 and r.json() == {"id": lot, "state": "graded", "status": "graded"}
    assert len(rows(GradeResult)) == 2 and rows(GradeResult)[-1].grade == "B"
    assert "lot.photo_retake" in [a.action for a in rows(AuditLog)]


def test_retake_of_graded_lot_regrades_and_keeps_one_listing_path():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    assert retake(h, lot).json()["state"] == "graded"
    assert len(rows(GradeResult)) == 2
    assert publish(h, lot).status_code == 200


def test_retake_not_allowed_once_listed_and_validates_photo():
    h = hdr(AGENT1)
    lot = graded_lot(h)
    assert retake(h, lot, photo=b"not a jpeg").json()["error"]["code"] == "photo_not_jpeg"
    publish(h, lot)
    assert retake(h, lot).json()["error"]["code"] == "illegal_transition"


def test_retake_needs_review_lot_is_409(monkeypatch):
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "needs_review", "reason": "low_confidence"})
    h = hdr(AGENT1)
    lot = post_lot(h).json()["id"]
    assert retake(h, lot).json()["error"]["code"] == "illegal_transition"


def test_retake_clears_old_grade_when_new_photo_is_bad(monkeypatch):
    h = hdr(AGENT1)
    lot = graded_lot(h)
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "photo_issue", "issue": "photo_too_blurry"})
    assert retake(h, lot).json() == {"id": lot, "state": "recorded", "status": "waiting",
                                     "photoIssue": "photo_too_blurry"}
    got = client.get(f"/api/v1/lots/{lot}", headers=h).json()
    assert got["grade"] is None and publish(h, lot).status_code == 409


def test_retake_scope_and_roles():
    lot = graded_lot(hdr(AGENT1))
    assert retake(hdr(AGENT2), lot).status_code == 403
    assert retake(hdr(FARMER), lot).status_code == 403


# ---- offers ------------------------------------------------------------------
def test_offers_pool_listed_lots_by_crop_and_grade():
    a1, a2 = hdr(AGENT1), hdr(AGENT2)
    publish(a1, graded_lot(a1, 1, "F-101", kg="10"))
    publish(a1, graded_lot(a1, 2, "F-102", kg="15.5"))
    publish(a2, graded_lot(a2, 3, "F-117", kg="4"))
    graded_lot(a2, 4, "F-123", kg="100")  # graded but not published: must not be offered
    r = client.get("/api/v1/offers", headers=hdr(BUYER))
    assert r.status_code == 200
    [o] = r.json()
    assert (o["id"], o["crop"], o["grade"], o["kg"], o["farmers"], o["hubs"], o["price"]) == \
        ("tomato-B", "tomato", "B", 29.5, 3, 2, 41)
    assert o["gradedAt"]


def test_reviewed_lot_can_be_published_and_appears_in_offers(monkeypatch):
    h = hdr(AGENT1)
    monkeypatch.setattr(grading, "grade", lambda b, c: {"kind": "needs_review", "reason": "low_confidence"})
    lot = post_lot(h).json()["id"]
    r = client.post(f"/api/v1/lots/{lot}/review", headers=h, json={"grade": "A", "reason": "looks fresh"})
    assert r.status_code == 200 and publish(h, lot).status_code == 200
    got = client.get("/api/v1/offers", headers=hdr(BUYER))
    assert got.status_code == 200 and [o["id"] for o in got.json()] == ["tomato-A"]


def test_offers_filters_roles_and_bad_grade():
    a1 = hdr(AGENT1)
    publish(a1, graded_lot(a1))
    b = hdr(BUYER)
    assert client.get("/api/v1/offers?crop=mango", headers=b).json() == []
    assert client.get("/api/v1/offers?crop=tomato&grade=B", headers=b).json()[0]["id"] == "tomato-B"
    assert client.get("/api/v1/offers?grade=A", headers=b).json() == []
    assert client.get("/api/v1/offers?grade=Z", headers=b).status_code == 422
    assert client.get("/api/v1/offers", headers=hdr(FARMER)).status_code == 403
    assert client.get("/api/v1/offers").status_code == 401


# ---- farmer views ------------------------------------------------------------
def test_farmer_me_and_only_own_lots():
    a1 = hdr(AGENT1)
    mine = graded_lot(a1, 1, "F-101")
    graded_lot(a1, 2, "F-102")
    publish(a1, mine)
    f = hdr(FARMER)
    me = client.get("/api/v1/farmers/me", headers=f).json()
    assert me["id"] == "F-101" and me["village"] == "Saturia" and me["hub"]["id"] == "H-1"
    assert me["hub"]["name"] == "Saturia Hub"
    lots = client.get("/api/v1/farmers/me/lots", headers=f).json()
    assert [x["id"] for x in lots] == [mine]
    assert lots[0] | {"date": None} == {"id": mine, "crop": "tomato", "grade": "B", "kg": 10, "price": 35,
                                        "paikar": None, "status": "waiting", "date": None, "payout": None}
    assert lots[0]["date"] == clock.today().isoformat()


def test_farmer_lots_newest_first_and_paikar_shown():
    a1 = hdr(AGENT1)
    graded_lot(a1, 1)
    graded_lot(a1, 2)
    client.post("/api/v1/hubs/me/paikar-quotes", headers=a1, json={"crop": "tomato", "price": 30})
    lots = client.get("/api/v1/farmers/me/lots", headers=hdr(FARMER)).json()
    assert [x["id"] for x in lots] == ["L-1002", "L-1001"]
    assert lots[0]["paikar"] == 30 and lots[0]["price"] is None  # price is locked only when published


def test_farmer_views_need_a_farmer():
    agent = hdr(AGENT1)
    for path in ("/api/v1/farmers/me", "/api/v1/farmers/me/lots"):
        assert client.get(path, headers=agent).status_code == 403
        assert client.get(path).status_code == 401


# ---- hub views ---------------------------------------------------------------
def test_hub_today_counts_only_own_hub():
    a1, a2 = hdr(AGENT1), hdr(AGENT2)
    graded_lot(a1, 1, "F-101", kg="10")
    graded_lot(a1, 2, "F-101", kg="5.5")
    graded_lot(a1, 3, "F-102", kg="1")
    graded_lot(a2, 4, "F-117", kg="99")
    assert client.get("/api/v1/hubs/me/today", headers=a1).json() == {"lots": 3, "kg": 16.5, "farmers": 2}
    assert client.get("/api/v1/hubs/me/today", headers=a2).json() == {"lots": 1, "kg": 99, "farmers": 1}


def test_hub_farmers_list_is_scoped_and_register_works():
    a1 = hdr(AGENT1)
    assert [f["id"] for f in client.get("/api/v1/hubs/me/farmers", headers=a1).json()] == ["F-101", "F-102"]
    r = client.post("/api/v1/hubs/me/farmers", headers=a1,
                    json={"en": "New Farmer", "bn": "নতুন", "village": "Saturia", "phone": "+8801712345678"})
    assert r.status_code == 201
    assert r.json() == {"id": "F-124", "en": "New Farmer", "bn": "নতুন", "village": "Saturia"}
    assert [f["id"] for f in client.get("/api/v1/hubs/me/farmers", headers=a1).json()][-1] == "F-124"
    assert post_lot(a1, farmer="F-124").status_code == 201  # usable at once
    assert "farmer.register" in [a.action for a in rows(AuditLog)]
    assert client.post("/api/v1/hubs/me/farmers", headers=hdr(AGENT2),
                       json={"en": "X", "village": "V", "phone": "+8801712345678"}).json()["error"]["code"] == "phone_taken"


@pytest.mark.parametrize("body", [{"en": "", "village": "V", "phone": "+8801712345678"},
                                  {"en": "A", "village": "", "phone": "+8801712345678"},
                                  {"en": "A", "village": "V", "phone": "01712345678"},
                                  {"en": "A", "village": "V", "phone": "+8801212345678"},
                                  {"en": "A" * 81, "village": "V", "phone": "+8801712345678"}])
def test_register_farmer_rejects_bad_input(body):
    before = len(rows(Farmer))
    assert client.post("/api/v1/hubs/me/farmers", headers=hdr(AGENT1), json=body).status_code == 422
    assert len(rows(Farmer)) == before


def test_hub_views_need_a_hub_agent():
    farmer, admin = hdr(FARMER), hdr(ADMIN)
    for method, path in (("get", "/api/v1/hubs/me/today"), ("get", "/api/v1/hubs/me/farmers"),
                         ("post", "/api/v1/hubs/me/farmers"), ("post", "/api/v1/hubs/me/paikar-quotes")):
        assert getattr(client, method)(path, headers=farmer).status_code == 403
        assert getattr(client, method)(path, headers=admin).status_code == 403


# ---- paikar quotes -----------------------------------------------------------
def quote(h, **b):
    return client.post("/api/v1/hubs/me/paikar-quotes", headers=h, json=b)


def test_paikar_quote_saved_in_poisha_and_replaced_same_day():
    h = hdr(AGENT1)
    r = quote(h, crop="tomato", price=31.5)
    assert r.status_code == 201 and r.json()["price"] == 31.5
    quote(h, crop="tomato", price=33)
    [q] = rows(PaikarQuote)
    assert (q.price_poisha, q.hub_id) == (3300, "H-1")
    assert "paikar.quote" in [a.action for a in rows(AuditLog)]


@pytest.mark.parametrize("b", [{"crop": "potato", "price": 30}, {"crop": "tomato", "price": 0},
                               {"crop": "tomato", "price": -5}, {"crop": "tomato", "price": 30.123},
                               {"crop": "tomato", "price": 100001}, {"crop": "tomato"}])
def test_paikar_quote_rejects_bad_input(b):
    assert quote(hdr(AGENT1), **b).status_code == 422
    assert rows(PaikarQuote) == []


# ---- crops -------------------------------------------------------------------
def seed_market(today, tomato_days=7, stale=False):
    with app_db.SessionLocal() as s:
        for i in range(tomato_days):
            d = today - timedelta(days=(30 if stale else 0) + tomato_days - 1 - i)
            s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=d, wholesale_poisha=3400 + 100 * i))
            s.add(MarketPrice(market_id="dhaka", crop_id="tomato", date=d, wholesale_poisha=5200))
        s.commit()


def by_id(rs):
    return {c["id"]: c for c in rs}


def test_crops_is_public_and_lists_every_crop_even_without_data():
    r = client.get("/api/v1/crops")
    assert r.status_code == 200 and r.headers["cache-control"] == "public, max-age=3600"
    crops = by_id(r.json())
    assert set(crops) == {"tomato", "mango", "papaya", "apple"}
    t = crops["tomato"]
    assert (t["en"], t["bn"], t["fairPrice"], t["advice"], t["stale"]) == ("Tomato", "টমেটো", None, None, True)
    assert t["history"] == [] and t["forecast"] == []


def test_crops_prices_history_paikar_and_advice():
    today = clock.today()
    seed_market(today)
    quote(hdr(AGENT1), crop="tomato", price=30)
    with app_db.SessionLocal() as s:
        for h in range(1, 4):
            s.add(Forecast(market_id="manikganj", crop_id="tomato", run_date=today, target_date=today + timedelta(days=h),
                           horizon=h, price_poisha=4000 + 100 * h, low_poisha=3900, high_poisha=4600,
                           model="lgbm", model_version="v1"))
        s.commit()
    t = by_id(client.get("/api/v1/crops").json())["tomato"]
    assert (t["fairPrice"], t["dhakaWholesale"], t["paikarOffer"]) == (40, 52, 30)
    assert t["advice"] == "hold" and t["forecastModel"] == "lgbm" and t["stale"] is False
    assert t["priceDate"] == today.isoformat()
    assert [h["actual"] for h in t["history"]] == [34, 35, 36, 37, 38, 39, 40]
    assert [f["forecast"] for f in t["forecast"]] == [41, 42, 43]
    assert t["forecast"][0] == {"day": (today + timedelta(days=1)).isoformat(), "forecast": 41, "low": 39, "high": 46}


def test_crops_advice_sell_when_forecast_does_not_beat_price():
    today = clock.today()
    seed_market(today)  # latest fair price 40
    with app_db.SessionLocal() as s:
        s.add(Forecast(market_id="manikganj", crop_id="tomato", run_date=today, target_date=today + timedelta(days=1),
                       horizon=1, price_poisha=4100, low_poisha=4000, high_poisha=4200, model="lgbm", model_version="v"))
        s.commit()  # 41 < 40 * 1.03 = 41.2
    assert by_id(client.get("/api/v1/crops").json())["tomato"]["advice"] == "sell"


def test_crops_advice_waits_only_as_long_as_the_crop_keeps():
    today = clock.today()
    seed_market(today)  # tomato keeps 48h, apple 168h
    with app_db.SessionLocal() as s:
        s.add(MarketPrice(market_id="manikganj", crop_id="apple", date=today, wholesale_poisha=4000))
        for crop in ("tomato", "apple"):
            for h in range(1, 8):
                s.add(Forecast(market_id="manikganj", crop_id=crop, run_date=today,
                               target_date=today + timedelta(days=h), horizon=h,
                               price_poisha=5000 if h == 5 else 4000, low_poisha=3900, high_poisha=5200,
                               model="lgbm", model_version="v"))
        s.commit()
    crops = by_id(client.get("/api/v1/crops").json())
    assert crops["tomato"]["advice"] == "sell"  # the peak is day 5; the tomatoes are gone by then
    assert crops["apple"]["advice"] == "hold"


def test_crops_manual_correction_beats_dam_row_and_old_data_is_stale():
    today = clock.today()
    seed_market(today, stale=True)
    with app_db.SessionLocal() as s:
        last = s.scalars(select(MarketPrice).where(MarketPrice.market_id == "manikganj")
                         .order_by(MarketPrice.date.desc())).first()
        s.add(MarketPrice(market_id="manikganj", crop_id="tomato", date=last.date, wholesale_poisha=999,
                          source="manual"))
        s.commit()
    t = by_id(client.get("/api/v1/crops").json())["tomato"]
    assert t["fairPrice"] == 9.99 and t["stale"] is True


def test_crops_drops_forecast_and_advice_when_data_is_over_7_days_old():
    today = clock.today()
    seed_market(today, stale=True)
    with app_db.SessionLocal() as s:
        s.add(Forecast(market_id="manikganj", crop_id="tomato", run_date=today, target_date=today + timedelta(days=1),
                       horizon=1, price_poisha=9000, low_poisha=8000, high_poisha=9500, model="lgbm", model_version="v1"))
        s.commit()
    t = by_id(client.get("/api/v1/crops").json())["tomato"]
    assert t["stale"] is True and t["forecast"] == [] and t["advice"] is None and t["fairPrice"] is not None


def test_crops_paikar_quote_older_than_3_days_is_ignored():
    with app_db.SessionLocal() as s:
        s.add(PaikarQuote(hub_id="H-1", crop_id="tomato", date=clock.today() - timedelta(days=2), price_poisha=2900,
                          reported_by=1))
        s.add(PaikarQuote(hub_id="H-1", crop_id="mango", date=clock.today() - timedelta(days=5), price_poisha=5000,
                          reported_by=1))
        s.commit()
    c = by_id(client.get("/api/v1/crops").json())
    assert c["tomato"]["paikarOffer"] == 29 and c["mango"]["paikarOffer"] is None


def test_crops_unknown_hub_is_404():
    assert client.get("/api/v1/crops?hub=H-99").status_code == 404
