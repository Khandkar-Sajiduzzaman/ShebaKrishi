"""Speed and cap check for pool() on 1,000 random lots. Run from the backend folder:  python -m scripts.bench_pooling"""
import random
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from app.orders import pooling
from app.orders.pooling import PoolLot, pool

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)
rng = random.Random(15)  # fixed seed: the share numbers are the same on every computer (the timing is not)
HUBS = {f"H-{i}": (rng.uniform(23.6, 24.0), rng.uniform(89.9, 90.5)) for i in range(1, 9)}
FARMERS = [f"F-{i}" for i in range(1, 9)]
# farmer F-1 grows the most, F-8 the least; ages stay under 48 h, so every lot is fresh
LOTS = [PoolLot(f"L-{i:04d}", rng.choice(list(HUBS)), rng.choices(FARMERS, weights=[8, 4, 2, 1, 1, 1, 1, 1])[0],
                rng.randint(50, 2000) * 1000, NOW - timedelta(hours=rng.uniform(0, 40))) for i in range(1000)]
OWNER = {l.id: l.farmer_id for l in LOTS}
BUYER = (23.794, 90.405)
ORDERS = [rng.randint(500, 40000) * 1000 for _ in range(300)]  # 0.5 to 40 tonnes; total stock is about 1,000 tonnes


def top_share(plan, need):
    per = defaultdict(int)
    for lot_id, g in plan:
        per[OWNER[lot_id]] += g
    return max(per.values()) / need


def main():
    t = time.perf_counter()
    for need in ORDERS:
        pool(LOTS, HUBS, BUYER, need, NOW, 48)
    print(f"{len(ORDERS)} orders over {len(LOTS)} lots: {(time.perf_counter() - t) * 1000 / len(ORDERS):.2f} ms per pool() call")
    for cap in (0.3, 0.5, 0.7, 1.0):  # tuning: how often does one farmer still give more than half of an order?
        pooling.FARMER_CAP = cap
        over = sum(top_share(pool(LOTS, HUBS, BUYER, need, NOW, 48), need) > 0.5 for need in ORDERS)
        print(f"FARMER_CAP {cap}: {over} of {len(ORDERS)} orders had one farmer giving more than half")
    pooling.FARMER_CAP = 0.5


if __name__ == "__main__":
    main()
