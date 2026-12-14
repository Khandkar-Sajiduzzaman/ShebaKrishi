"""Demo seed matching the mockup story (test-plan.md). Safe to run twice.

    python -m app.seed
Demo logins (OTP_DEMO_MODE=true shows the code): admin +8801700000001, hub agents +8801700000002 (Saturia)
and +8801700000003 (Singair), buyer +8801700000004, farmer Rahim +8801711000101.
"""
from datetime import date

from sqlalchemy.orm import Session

from . import clock
from .db import SessionLocal
from .models import Buyer, Crop, Farmer, GradePrice, Hub, HubAgent, User

# freshness_hours: demo estimates, no source gives hours per grade drop (confirm with hub agents)
CROPS = [("tomato", "Tomato", "টমেটো", "#dc2626", 48), ("mango", "Mango", "আম", "#f59e0b", 72),
         ("papaya", "Papaya", "পেঁপে", "#ea580c", 48), ("apple", "Apple", "আপেল", "#b91c1c", 168)]
HUBS = [("H-1", "Saturia Hub", 23.937, 90.035, "manikganj"), ("H-2", "Singair Hub", 23.815, 90.152, "manikganj")]
# farmer price per kg in taka, from frontend/src/mock/market.json; buyer pays +6 (hub 1 + delivery 2 + platform 3)
GRADE_TAKA = {"tomato": (40, 35, 28), "mango": (80, 70, 55), "papaya": (48, 42, 33), "apple": (200, 175, 140)}
FARMERS = [("F-101", "Rahim Uddin", "রহিম উদ্দিন", "Saturia", "H-1", "+8801711000101"),
           ("F-102", "Amena Begum", "আমেনা বেগম", "Saturia", "H-1", "+8801711000102"),
           ("F-117", "Karim Mia", "করিম মিয়া", "Singair", "H-2", "+8801711000117"),
           ("F-123", "Shefali Khatun", "শেফালী খাতুন", "Singair", "H-2", "+8801711000123")]


def _user(db: Session, phone: str, role: str) -> User:
    u = db.query(User).filter_by(phone=phone).one_or_none() or User(phone=phone, role=role)
    db.add(u)
    db.flush()
    return u


def seed(db: Session, today: date | None = None) -> None:
    today = today or clock.today()
    for c in CROPS:
        db.merge(Crop(id=c[0], name_en=c[1], name_bn=c[2], color=c[3], freshness_hours=c[4]))
    for h in HUBS:
        db.merge(Hub(id=h[0], name=h[1], lat=h[2], lng=h[3], district_market_id=h[4]))
    db.flush()
    _user(db, "+8801700000001", "admin")
    for phone, hub in (("+8801700000002", "H-1"), ("+8801700000003", "H-2")):
        db.merge(HubAgent(user_id=_user(db, phone, "hub_agent").id, hub_id=hub))
    db.merge(Buyer(id="B-1", user_id=_user(db, "+8801700000004", "buyer").id,
                   business_name="Green Bowl Restaurant, Banani", address="Banani, Dhaka", lat=23.794, lng=90.405))
    for fid, en, bn, village, hub, phone in FARMERS:
        db.merge(Farmer(id=fid, user_id=_user(db, phone, "farmer").id, name_en=en, name_bn=bn, village=village,
                        home_hub_id=hub))
    for crop, taka in GRADE_TAKA.items():
        for grade, farmer in zip("ABC", taka):
            row = db.query(GradePrice).filter_by(crop_id=crop, grade=grade, date=today).one_or_none()
            if not row:
                db.add(GradePrice(crop_id=crop, grade=grade, date=today,
                                  farmer_price_poisha=farmer * 100, buyer_price_poisha=(farmer + 6) * 100))
    db.commit()


if __name__ == "__main__":
    with SessionLocal() as s:
        seed(s)
    print("seeded")
