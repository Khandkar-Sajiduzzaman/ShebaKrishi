"""Unit tests for app/orders/pooling.py. No database is used here (the autouse fixture in conftest.py still
builds an empty in-memory one for every test; that is harmless). Run: python -m pytest tests/test_pooling.py -q"""
import ast
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.logistics.routing import haversine_km as routing_haversine_km
from app.orders import pooling
from app.orders.pooling import InsufficientSupply, PoolLot, haversine_km, pool

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)
HUBS = {"H-1": (23.937, 90.035), "H-2": (23.815, 90.152)}  # Saturia, Singair (the two seed hubs)
BUYER = (23.794, 90.405)  # B-1, Banani
KG = 1000


def lot(id, hub, farmer, kg, age_h=1):
    return PoolLot(id, hub, farmer, kg * KG, NOW - timedelta(hours=age_h))


def run(lots, need_kg, fresh_h=48, hubs=HUBS, buyer=BUYER):
    return pool(lots, hubs, buyer, need_kg * KG, NOW, fresh_h)


def by_farmer(plan, lots):
    owner = {l.id: l.farmer_id for l in lots}
    out = {}
    for lid, g in plan:
        out[owner[lid]] = out.get(owner[lid], 0) + g
    return out


# ---- the basic promises --------------------------------------------------------
def test_total_equals_need_exactly():
    lots = [lot("L-1", "H-1", "F-101", 300), lot("L-2", "H-2", "F-117", 250), lot("L-3", "H-2", "F-123", 200)]
    plan = run(lots, 400)
    assert sum(g for _, g in plan) == 400 * KG


def test_never_takes_more_than_a_lot_holds_and_uses_a_lot_once():
    lots = [lot("L-1", "H-1", "F-101", 10), lot("L-2", "H-1", "F-102", 10), lot("L-3", "H-2", "F-117", 10)]
    plan = run(lots, 25)
    weight = {l.id: l.weight_g for l in lots}
    assert all(0 < g <= weight[lid] for lid, g in plan)
    assert len({lid for lid, _ in plan}) == len(plan)


def test_partial_take_of_the_last_lot():
    lots = [lot("L-1", "H-2", "F-117", 40, age_h=9), lot("L-2", "H-2", "F-123", 40, age_h=8), lot("L-3", "H-2", "F-101", 40)]
    assert run(lots, 100) == [("L-1", 40 * KG), ("L-2", 40 * KG), ("L-3", 20 * KG)]


def test_need_not_positive_raises_value_error():
    lots = [lot("L-1", "H-2", "F-117", 100)]
    for bad in (0, -5):
        with pytest.raises(ValueError):
            pool(lots, HUBS, BUYER, bad, NOW, 48)


# ---- supply, freshness ---------------------------------------------------------
def test_insufficient_supply_reports_available_g():
    lots = [lot("L-1", "H-1", "F-101", 300), lot("L-2", "H-2", "F-117", 250)]
    with pytest.raises(InsufficientSupply) as e:
        run(lots, 800)
    assert e.value.available_g == 550 * KG


def test_stale_lots_are_dropped_and_not_counted_as_available():
    lots = [lot("L-1", "H-2", "F-117", 100, age_h=2), lot("L-2", "H-2", "F-123", 500, age_h=49)]
    assert run(lots, 100) == [("L-1", 100 * KG)]
    with pytest.raises(InsufficientSupply) as e:
        run(lots, 101)
    assert e.value.available_g == 100 * KG


def test_freshness_limit_is_inclusive():
    on_limit = PoolLot("L-1", "H-2", "F-117", 10, NOW - timedelta(hours=48))
    one_second_over = PoolLot("L-2", "H-2", "F-123", 10, NOW - timedelta(hours=48, seconds=1))
    assert pool([on_limit, one_second_over], HUBS, BUYER, 10, NOW, 48) == [("L-1", 10)]


def test_naive_database_timestamps_count_as_utc():
    naive = PoolLot("L-1", "H-2", "F-117", 10, (NOW - timedelta(hours=1)).replace(tzinfo=None))
    assert pool([naive], HUBS, BUYER, 10, NOW, 48) == [("L-1", 10)]


# ---- hub order, inside-hub order, tie-breaks -------------------------------------
def test_nearest_hub_is_used_first():
    assert haversine_km(HUBS["H-2"], BUYER) < haversine_km(HUBS["H-1"], BUYER)
    lots = [lot("L-1", "H-1", "F-101", 100), lot("L-2", "H-2", "F-117", 100), lot("L-3", "H-2", "F-123", 100)]
    assert run(lots, 50) == [("L-2", 25 * KG), ("L-3", 25 * KG)]  # cap is 25 kg, so two farmers, both at H-2


def test_oldest_lot_first_inside_a_hub_then_lot_id():
    lots = [lot("L-3", "H-2", "F-123", 10, age_h=5), lot("L-1", "H-2", "F-117", 10, age_h=9),
            lot("L-2", "H-2", "F-102", 10, age_h=5)]
    assert [lid for lid, _ in run(lots, 30)] == ["L-1", "L-2", "L-3"]


def test_equal_distance_hubs_prefer_more_stock_then_hub_id():
    same = {"H-A": (23.9, 90.1), "H-B": (23.9, 90.1)}
    lots = [lot("L-1", "H-A", "F-1", 10), lot("L-4", "H-A", "F-4", 10), lot("L-2", "H-B", "F-2", 30), lot("L-3", "H-B", "F-3", 30)]
    assert pool(lots, same, BUYER, 10 * KG, NOW, 48) == [("L-2", 5 * KG), ("L-3", 5 * KG)]  # H-B holds more
    lots = [lot("L-1", "H-A", "F-1", 10), lot("L-4", "H-A", "F-4", 10), lot("L-2", "H-B", "F-2", 10), lot("L-3", "H-B", "F-3", 10)]
    assert pool(lots, same, BUYER, 10 * KG, NOW, 48) == [("L-1", 5 * KG), ("L-4", 5 * KG)]  # equal stock: lower hub id


def test_same_answer_for_any_input_order():
    lots = [lot(f"L-{i}", "H-1" if i % 2 else "H-2", f"F-{i % 3}", 40 + i, age_h=1 + i % 4) for i in range(12)]
    want = run(lots, 200)
    rng = random.Random(7)
    for _ in range(20):
        rng.shuffle(lots)
        assert run(lots, 200) == want


# ---- the farmer cap ---------------------------------------------------------------
def test_farmer_cap_is_respected_when_possible():
    # F-117 alone could fill the order; the cap (50% of 400 kg) must hand 200 kg to others
    lots = [lot("L-1", "H-2", "F-117", 400, age_h=9), lot("L-2", "H-2", "F-123", 300), lot("L-3", "H-1", "F-101", 300)]
    got = by_farmer(run(lots, 400), lots)
    assert got["F-117"] == 200 * KG and sum(got.values()) == 400 * KG


def test_farmer_cap_is_relaxed_in_pass_2_when_it_cannot_be_kept():
    lots = [lot("L-1", "H-2", "F-117", 600), lot("L-2", "H-1", "F-101", 100)]
    plan = run(lots, 500)  # cap 250 kg: pass 1 finds only 350 kg, so pass 2 lets F-117 give all 500
    assert plan == [("L-1", 500 * KG)]


# ---- the distance helper is shared with routing, unchanged -------------------------
def test_distance_is_unchanged_after_sharing_the_routing_helper():
    # pinned outputs of the old pooling formula (Dec 15 pack worked example): same km to 9 significant figures
    assert haversine_km(HUBS["H-1"], BUYER) == pytest.approx(40.846472286760225, rel=1e-9)
    assert haversine_km(HUBS["H-2"], BUYER) == pytest.approx(25.844780207665398, rel=1e-9)
    assert haversine_km(HUBS["H-1"], HUBS["H-2"]) == pytest.approx(18.043206752661078, rel=1e-9)
    assert haversine_km(BUYER, BUYER) == 0.0
    # the tuple helper is exactly the routing one, not a second copy of the formula
    assert haversine_km(HUBS["H-2"], BUYER) == routing_haversine_km(*HUBS["H-2"], *BUYER)


# ---- the module stays pure ----------------------------------------------------------
def test_module_imports_no_database_or_web_code():
    tree = ast.parse(Path(pooling.__file__).read_text(encoding="utf-8"))
    names = {n.names[0].name.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.Import)}
    names |= {n.module.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module}
    assert not names & {"sqlalchemy", "fastapi", "pydantic"}
    # the shared distance helper is the one allowed app import; nothing else from the web/DB stack
    full = {n.names[0].name for n in ast.walk(tree) if isinstance(n, ast.Import)}
    full |= {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module}
    assert {m for m in full if m.split(".")[0] == "app"} <= {"app.logistics.routing"}


# ---- 200 random cases: the rules must hold for every one ------------------------------
def test_random_cases_keep_every_invariant():
    rng = random.Random(15)
    hub_pos = {f"H-{i}": (rng.uniform(23.6, 24.0), rng.uniform(89.9, 90.5)) for i in range(4)}
    for case in range(200):
        limit = 48
        lots = [PoolLot(f"L-{i:03d}", rng.choice(list(hub_pos)), f"F-{rng.randint(1, 6)}", rng.randint(1, 80) * KG,
                        NOW - timedelta(hours=rng.uniform(0, 60))) for i in range(rng.randint(1, 25))]
        buyer = (rng.uniform(23.6, 24.0), rng.uniform(89.9, 90.5))
        need = rng.randint(1, 900) * KG
        fresh = [l for l in lots if NOW - l.graded_at <= timedelta(hours=limit)]
        available = sum(l.weight_g for l in fresh)
        if available < need:
            with pytest.raises(InsufficientSupply) as e:
                pool(lots, hub_pos, buyer, need, NOW, limit)
            assert e.value.available_g == available
            continue
        plan = pool(lots, hub_pos, buyer, need, NOW, limit)
        weight = {l.id: l.weight_g for l in fresh}
        assert sum(g for _, g in plan) == need, case
        assert all(lid in weight and 0 < g <= weight[lid] for lid, g in plan), case  # also: no stale lot
        assert len({lid for lid, _ in plan}) == len(plan), case
        shuffled = lots[:]
        rng.shuffle(shuffled)
        assert pool(shuffled, hub_pos, buyer, need, NOW, limit) == plan, case
        # independent check of the cap: pass 1 can succeed exactly when sum of min(farmer stock, cap) >= need
        cap = math.ceil(need * 0.5)
        stock = {}
        for l in fresh:
            stock[l.farmer_id] = stock.get(l.farmer_id, 0) + l.weight_g
        if sum(min(s, cap) for s in stock.values()) >= need:
            assert max(by_farmer(plan, lots).values()) <= cap, case
