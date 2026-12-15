"""Pooling: pick which lots fill one buyer order (architecture.md section 6).

Pure function. No database, no FastAPI. The caller (P1's orders service) passes only lots that are
listed, of the same crop and of the same grade. pool() never looks at crop or grade itself.
"""
import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

FARMER_CAP = 0.5  # no farmer supplies more than this share of one order, if it can be avoided


@dataclass(frozen=True)
class PoolLot:
    id: str
    hub_id: str
    farmer_id: str
    weight_g: int
    graded_at: datetime


class InsufficientSupply(Exception):
    def __init__(self, available_g: int):
        super().__init__(f"only {available_g} g available")
        self.available_g = available_g


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Straight-line distance in km between two (lat, lng) points on the Earth."""
    (lat1, lng1), (lat2, lng2) = a, b
    p1, p2 = math.radians(lat1), math.radians(lat2)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(h))


def _utc(ts: datetime) -> datetime:
    """SQLite hands back naive timestamps (stored as UTC); treat them as UTC, like app.clock.day_of."""
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def pool(lots: list[PoolLot], hub_pos: dict[str, tuple[float, float]], buyer_pos: tuple[float, float],
         need_g: int, now: datetime, freshness_hours: int) -> list[tuple[str, int]]:
    """Return [(lot_id, take_g), ...] whose take_g add up to exactly need_g.

    Raises ValueError if need_g <= 0 and InsufficientSupply(available_g) if the fresh lots hold less than need_g.
    A lot may be taken only in part; the caller splits it.
    """
    if need_g <= 0:
        raise ValueError("need_g must be positive")
    now = _utc(now)
    limit = timedelta(hours=freshness_hours)
    fresh = [(l, _utc(l.graded_at)) for l in lots if l.weight_g > 0 and now - _utc(l.graded_at) <= limit]
    available = sum(l.weight_g for l, _ in fresh)
    if available < need_g:
        raise InsufficientSupply(available)

    by_hub: dict[str, list] = defaultdict(list)
    for l, at in fresh:
        by_hub[l.hub_id].append((at, l.id, l))
    # nearest hub first, then the hub with more stock, then hub id; inside a hub oldest lot first
    hubs = sorted(by_hub, key=lambda h: (haversine_km(hub_pos[h], buyer_pos), -sum(x[2].weight_g for x in by_hub[h]), h))

    for cap in (math.ceil(need_g * FARMER_CAP), math.inf):  # pass 2 drops the farmer cap
        need, plan, per_farmer = need_g, [], defaultdict(int)
        for h in hubs:
            for _, _, l in sorted(by_hub[h], key=lambda x: (x[0], x[1])):
                take = min(l.weight_g, need, cap - per_farmer[l.farmer_id])
                if take <= 0:
                    continue
                plan.append((l.id, int(take)))
                per_farmer[l.farmer_id] += take
                need -= take
                if need == 0:
                    return plan
    raise InsufficientSupply(available)  # not reachable: pass 2 has no cap and supply >= need_g
