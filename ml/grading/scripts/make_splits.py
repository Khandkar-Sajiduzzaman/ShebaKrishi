"""Split photos by lot, balancing image counts within each crop/grade.

Input: labels.csv (file, lot_id, crop, grade)
Output: same columns plus split (train, val, test).
Run: python -m ml.grading.scripts.make_splits labels.csv splits.csv
"""
import csv
import random
import sys
from collections import Counter, defaultdict

SPLITS = ("train", "val", "test")


def assign(lot_ids, seed=42, frac=(0.70, 0.15)):
    """Original ID-only splitter, retained for compatibility."""
    lots = sorted(set(lot_ids))
    random.Random(seed).shuffle(lots)
    a, b = round(len(lots) * frac[0]), round(len(lots) * (frac[0] + frac[1]))
    return {lot: "train" if i < a else "val" if i < b else "test" for i, lot in enumerate(lots)}


def assign_stratified(rows, seed=42, frac=(0.70, 0.15)):
    """Assign intact lots by crop/grade, targeting photo rather than lot counts."""
    ratios = (*frac, 1 - sum(frac))
    if len(ratios) != 3 or min(ratios) <= 0:
        raise ValueError("All three split fractions must be positive")
    categories = defaultdict(Counter)
    lot_labels = {}
    for row in rows:
        lot = row["lot_id"]
        category = (row["crop"], row["grade"])
        if not lot:
            raise ValueError("Missing lot ID")
        if lot in lot_labels and lot_labels[lot] != category:
            raise ValueError(f"Lot {lot} has multiple labels; review it before splitting")
        lot_labels[lot] = category
        categories[category][lot] += 1

    rng = random.Random(seed)
    result = {}
    for category, sizes in sorted(categories.items()):
        lots = sorted(sizes)
        rng.shuffle(lots)
        lots.sort(key=sizes.get, reverse=True)
        targets = [sum(sizes.values()) * r for r in ratios]
        counts = [0, 0, 0]
        lot_counts = [0, 0, 0]
        chosen = {}
        # With fewer than three lots, keep training represented first.
        active = list(range(min(3, len(lots))))
        for i, lot in enumerate(lots):
            empty = [s for s in active if lot_counts[s] == 0]
            eligible = empty if len(lots) - i == len(empty) else active
            n = sizes[lot]
            # Incremental squared error from each target photo count.
            s = min(eligible, key=lambda j: (counts[j] + n - targets[j]) ** 2
                    - (counts[j] - targets[j]) ** 2)
            chosen[lot] = s
            counts[s] += n
            lot_counts[s] += 1

        # Improve the greedy allocation by moving entire lots, never
        # removing the last lot from a represented split.
        while True:
            best = None
            best_delta = -1e-9
            for lot in lots:
                a = chosen[lot]
                if lot_counts[a] <= 1:
                    continue
                n = sizes[lot]
                for b in active:
                    if a == b:
                        continue
                    delta = ((counts[a] - n - targets[a]) ** 2
                             + (counts[b] + n - targets[b]) ** 2
                             - (counts[a] - targets[a]) ** 2
                             - (counts[b] - targets[b]) ** 2)
                    if delta < best_delta:
                        best_delta, best = delta, (lot, a, b)
            if best is None:
                break
            lot, a, b = best
            chosen[lot] = b
            counts[a] -= sizes[lot]
            counts[b] += sizes[lot]
            lot_counts[a] -= 1
            lot_counts[b] += 1

        result.update({lot: SPLITS[s] for lot, s in chosen.items()})
        label = "/".join(x for x in category if x)
        print(f"{label}: " + ", ".join(f"{s}={n}" for s, n in zip(SPLITS, counts)))
        if len(lots) < 3:
            print(f"WARNING: {label} has only {len(lots)} lot(s); all splits cannot be represented")
    return result


def main(src, dst):
    with open(src, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise ValueError("labels.csv is empty")
    split = assign_stratified(rows)
    with open(dst, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=[*rows[0].keys(), "split"])
        w.writeheader()
        for row in rows:
            w.writerow({**row, "split": split[row["lot_id"]]})
    print({s: sum(1 for row in rows if split[row["lot_id"]] == s) for s in SPLITS})


if __name__ == "__main__":
    main(*sys.argv[1:3])
