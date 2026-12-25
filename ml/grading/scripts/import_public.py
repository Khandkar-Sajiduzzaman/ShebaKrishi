"""Copy a downloaded public dataset into the raw/<crop>/<grade>/ layout, so the other tools work unchanged.

Run:  python -m ml.grading.scripts.import_public PREFIX SRC_DIR RAW_DIR FOLDER=crop/grade [FOLDER=other ...]
  FOLDER   a folder name anywhere in the path inside SRC_DIR (case ignored), e.g. "1st grade"=mango/A
  PREFIX   short source tag put in front of every file name, e.g. afruit (no clash between datasets)
Rules:
- Folders with "augment" in the name are skipped: copies of one photo must not land in both train and test.
- Exact duplicate files are imported once. A file that sits under two DIFFERENT labels is dropped from both
  (label conflict; AFruitDB has 3 such mango pairs).
- Lots: photos named like IMG_20230819_192101.jpg (date_time) that were taken within GAP_S seconds of the
  previous one in the same crop/grade form one lot (one shooting burst of the same fruit pile). Without a
  timestamp in the name, every photo is its own lot.
- Photos longer than MAX_SIDE pixels are shrunk (phone photos are 12 MP; the model sees 224 px).
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

from ml.grading.scripts.build_labels import CROPS, EXT, GRADES

GAP_S, MAX_SIDE = 60, 800  # shortcut: gap is a guess from AFruitDB timestamps, raise it if sessions leak across splits
STAMP = re.compile(r"(\d{8})[_-](\d{6})")


def parse(pairs: list[str]) -> dict[str, tuple[str, str]]:
    out = {}
    for p in pairs:
        folder, _, dest = p.partition("=")
        crop, _, grade = dest.partition("/")
        ok = crop == "other" and not grade or crop in CROPS and grade in GRADES
        if not folder or not ok:
            raise ValueError(f"bad mapping '{p}', want FOLDER=crop/grade or FOLDER=other")
        out[folder.lower()] = (crop, grade)
    return out


def seconds(stem: str) -> int | None:
    m = STAMP.search(stem)
    if not m:
        return None
    d, t = m.groups()
    day = (int(d[:4]) * 372 + int(d[4:6]) * 31 + int(d[6:])) * 86400  # not calendar-exact, only ordering and gaps matter
    return day + int(t[:2]) * 3600 + int(t[2:4]) * 60 + int(t[4:])


def put(p: Path, t: Path) -> None:
    with Image.open(p) as im:
        if max(im.size) <= MAX_SIDE:
            shutil.copy2(p, t)
            return
        im.draft("RGB", (2 * MAX_SIDE, 2 * MAX_SIDE))  # JPEG shrinks while decoding: a tenth of the memory
        im = im.convert("RGB")
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        im.save(t, quality=92)


def import_public(prefix: str, src: Path, raw: Path, mapping: dict[str, tuple[str, str]]) -> dict[str, int]:
    hits, labels = [], {}  # labels: file hash -> set of (crop, grade)
    for p in sorted(src.rglob("*")):
        if p.suffix.lower() not in EXT:
            continue
        dirs = [d.lower() for d in p.relative_to(src).parts[:-1]]
        if any("augment" in d for d in dirs):
            continue
        hit = next((mapping[d] for d in reversed(dirs) if d in mapping), None)
        if hit is None:
            continue
        h = hashlib.sha1(p.read_bytes()).hexdigest()
        labels.setdefault(h, set()).add(hit)
        hits.append((p, hit, h))

    groups: dict[tuple[str, str], list[Path]] = {}
    seen = set()
    for p, hit, h in hits:
        if len(labels[h]) > 1 or h in seen:  # conflicting label, or exact copy of a file already taken
            continue
        seen.add(h)
        groups.setdefault(hit, []).append(p)

    counts: dict[str, int] = {}
    for (crop, grade), files in groups.items():
        dest = raw / crop / grade if grade else raw / crop
        dest.mkdir(parents=True, exist_ok=True)
        files.sort(key=lambda p: (seconds(p.stem) is None, seconds(p.stem) or 0, p.name))
        lot, prev = 0, None
        for p in files:
            s = seconds(p.stem)
            if s is None or prev is None or s - prev > GAP_S:
                lot += 1
            prev = s
            stem, n = p.stem, 0
            while True:  # same file name in two sub-folders
                name = (f"{prefix}-{stem}" if not grade  # "other" photos need no lot id
                        else f"{prefix}-{stem}__0" if s is None else f"{prefix}-{grade}{lot}__{stem}")
                t = dest / f"{name}{p.suffix.lower()}"
                if not t.exists():
                    break
                n += 1
                stem = f"{p.stem}-{n}"
            put(p, t)
            key = f"{crop}/{grade}" if grade else crop
            counts[key] = counts.get(key, 0) + 1
    return counts


if __name__ == "__main__":
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    for k, v in sorted(import_public(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]), parse(sys.argv[4:])).items()):
        print(f"{k}: {v}")
