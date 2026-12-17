# How ShebaKrishi pools lots into one order

Code: `backend/app/orders/pooling.py`. Tests: `backend/tests/test_pooling.py`. Rules: `build-round-docs/architecture.md` section 6.

## The problem

A restaurant orders 400 kg of grade A tomatoes. No single farmer has that much. Many small lots sit in several hubs.
The function `pool()` decides which lots, and how many grams of each, fill the order.

## What goes in, what comes out

- In: the listed lots of that crop and grade (the caller filters crop and grade), the hub positions, the buyer position, the grams needed, the time now, and the crop's freshness hours.
- Out: a list of `(lot id, grams to take)` whose grams add up to exactly the order. If the fresh stock is too small it raises `InsufficientSupply` and says how many grams exist.
- `pool()` never touches the database. The orders service reads the lots, calls it, and writes the result.

## The rules, in order

1. Drop lots older than the freshness limit (a lot exactly at the limit is still fresh).
2. Not enough fresh stock? Stop with `InsufficientSupply`.
3. Sort the hubs: nearest to the buyer first (straight-line distance), then the hub with more stock, then hub id.
4. Inside a hub take the oldest lot first (less spoilage), then lower lot id.
5. Pass 1: no farmer may give more than half of the order. Take from the lots in that order until the order is full.
6. If pass 1 cannot fill the order (for example one farmer owns nearly all the stock), pass 2 starts again with no farmer limit.
7. A lot can be taken in part. The orders service splits the last lot and keeps the rest listed.

Grade is never relaxed: a grade A order never takes a grade B lot. Same input always gives the same output, because every sort ends in an id.

## A worked example (real output of the code)

Hubs: H-1 Saturia is 40.8 km and H-2 Singair is 25.8 km from the buyer B-1 in Banani. Lots: L-1 F-101 at H-1 300 kg; L-2 F-117 at H-2 250 kg (8 hours old); L-3 F-123 at H-2 200 kg (3 hours old).

| Order | Result | Why |
|---|---|---|
| 400 kg | L-2 200 kg, L-3 200 kg | H-2 is nearer. The cap is 200 kg, so F-117 gives 200 kg of 250 kg |
| 600 kg | L-2 250 kg, L-3 200 kg, L-1 150 kg | H-2 is empty, so the rest comes from H-1 |
| 800 kg | InsufficientSupply, 750 kg available | Only 750 kg exist |

## Limits we know about

- Distance is straight-line, not road distance. Route planning (P2) uses road estimates later.
- The 50% cap is a first guess. `python -m scripts.bench_pooling` shows how the cap changes the result.
- Lots are not locked here. The orders service locks them in the database before it calls `pool()`.
