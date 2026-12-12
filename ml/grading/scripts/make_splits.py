"""Split photos into train / val / test BY LOT, never by photo.
Photos of one lot look alike; if they land in both train and test, the score is fake.

Input  labels.csv columns: file,lot_id,crop,grade     (grade empty for crop = other)
Output splits.csv: the same columns plus split = train | val | test
Run:   python -m ml.grading.scripts.make_splits labels.csv splits.csv
"""
import csv
import random
import sys


def assign(lot_ids, seed=42, frac=(0.70, 0.15)):
    """Map each lot id to a split. Deterministic for the same ids and seed."""
    lots = sorted(set(lot_ids))
    random.Random(seed).shuffle(lots)
    a, b = round(len(lots) * frac[0]), round(len(lots) * (frac[0] + frac[1]))
    return {lot: "train" if i < a else "val" if i < b else "test" for i, lot in enumerate(lots)}


def main(src, dst):
    rows = list(csv.DictReader(open(src, newline="", encoding="utf-8")))
    split = assign(r["lot_id"] for r in rows)
    with open(dst, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=[*rows[0].keys(), "split"])
        w.writeheader()
        for r in rows:
            w.writerow({**r, "split": split[r["lot_id"]]})
    print({s: sum(1 for r in rows if split[r["lot_id"]] == s) for s in ("train", "val", "test")})


if __name__ == "__main__":
    main(*sys.argv[1:3])
