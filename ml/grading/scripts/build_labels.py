"""Write labels.csv from the photo folders, so nobody types 500 rows by hand.

Layout:  data/raw/<crop>/<grade>/<lotid>__<n>.jpg   and   data/raw/other/<anything>.jpg
The lot id is the text before "__" in the file name. A photo without "__" becomes its own lot (and is
reported), which is only safe when you really have one photo per lot.
Run:  python -m ml.grading.scripts.build_labels data/raw labels.csv
"""
import csv
import sys
from pathlib import Path

CROPS, GRADES, EXT = ("tomato", "mango", "papaya", "apple"), ("A", "B", "C"), {".jpg", ".jpeg", ".png"}


def build(root: Path) -> tuple[list[dict], list[str]]:
    rows, notes = [], []
    for p in sorted(root.rglob("*")):
        if p.suffix.lower() not in EXT:
            continue
        parts = p.relative_to(root).parts
        if len(parts) == 3 and parts[0] in CROPS and parts[1] in GRADES:
            crop, grade = parts[0], parts[1]
        elif len(parts) == 2 and parts[0] == "other":
            crop, grade = "other", ""
        else:
            notes.append(f"skipped, wrong folder: {'/'.join(parts)}")
            continue
        if "__" in p.stem:
            lot = f"{crop}-{p.stem.split('__')[0]}"
        else:
            lot = f"{crop}-{p.stem}"
            notes.append(f"no '__' in name, own lot: {'/'.join(parts)}")
        rows.append({"file": "/".join(parts), "lot_id": lot, "crop": crop, "grade": grade})
    return rows, notes


def main(root: str, out: str) -> None:
    rows, notes = build(Path(root))
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["file", "lot_id", "crop", "grade"])
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} photos, {len({r['lot_id'] for r in rows})} lots -> {out}")
    for n in notes[:20]:
        print("NOTE:", n)


if __name__ == "__main__":
    main(*sys.argv[1:3])
