"""One definition of "today": the Dhaka calendar day. Render runs in UTC, so date.today() would roll over at 6 AM."""
from datetime import date, datetime, timedelta, timezone

DHAKA = timezone(timedelta(hours=6))  # Bangladesh has no daylight saving


def today() -> date:
    return datetime.now(DHAKA).date()


def day_of(ts: datetime) -> date:
    """Dhaka day of a DB timestamp (stored UTC; SQLite returns them naive)."""
    return (ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)).astimezone(DHAKA).date()
