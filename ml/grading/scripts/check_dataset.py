"""Check the photo folder before training: counts per crop and grade, unreadable files,
photos smaller than the model input, and exact duplicates (the same photo twice leaks into test).

Layout:  data/raw/<crop>/<grade>/*.jpg   crop = tomato | mango | papaya | apple, grade = A | B | C
         data/raw/other/*.jpg            not-our-crop photos, no grade (teaches the crop head to say "other")
Run:     python -m ml.grading.scripts.check_dataset data/raw
"""
import hashlib
import sys
from collections import Counter
from pathlib import Path

from PIL import Image

CROPS, GRADES, MIN_SIDE = ("tomato", "mango", "papaya", "apple"), ("A", "B", "C"), 224
EXT = {".jpg", ".jpeg", ".png"}


def scan(root: Path) -> tuple[Counter, list[str]]:
    """Returns (count per 'crop/grade', list of problem strings)."""
    counts, problems, seen = Counter(), [], {}
    for p in sorted(root.rglob("*")):
        if p.suffix.lower() not in EXT:
            continue
        rel = p.relative_to(root)
        parts = rel.parts
        if len(parts) == 3 and parts[0] in CROPS and parts[1] in GRADES:
            key = f"{parts[0]}/{parts[1]}"
        elif len(parts) == 2 and parts[0] == "other":
            key = "other"
        else:
            problems.append(f"wrong folder: {rel}")
            continue
        try:
            with Image.open(p) as im:
                im.load()
                if min(im.size) < MIN_SIDE:
                    problems.append(f"too small {im.size}: {rel}")
        except Exception as e:  # corrupt file, not an image, truncated download
            problems.append(f"unreadable ({type(e).__name__}): {rel}")
            continue
        digest = hashlib.sha256(p.read_bytes()).hexdigest()
        if digest in seen:
            problems.append(f"duplicate of {seen[digest]}: {rel}")
        else:
            seen[digest] = rel
        counts[key] += 1
    return counts, problems


def main(root: str) -> int:
    counts, problems = scan(Path(root))
    for key in sorted(counts):
        print(f"{key:12} {counts[key]:5}")
    for pr in problems:
        print("PROBLEM:", pr)
    print(f"{sum(counts.values())} photos, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "data/raw"))
