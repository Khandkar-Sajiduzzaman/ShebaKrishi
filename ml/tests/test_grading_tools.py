import numpy as np
from PIL import Image

from ml.grading.quality import photo_issue
from ml.grading.scripts.check_dataset import scan
from ml.grading.scripts.make_splits import assign


def save(path, arr):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr.astype("uint8")).save(path)


def noise(seed, size=256):
    return np.random.default_rng(seed).integers(0, 255, (size, size, 3))


def test_scan_counts_and_flags_duplicate_small_and_wrong_folder(tmp_path):
    save(tmp_path / "tomato/A/1.jpg", noise(1))
    save(tmp_path / "tomato/A/2.jpg", noise(2))
    (tmp_path / "tomato/A/3.jpg").write_bytes((tmp_path / "tomato/A/1.jpg").read_bytes())  # exact copy
    save(tmp_path / "tomato/B/small.jpg", noise(3, size=100))
    save(tmp_path / "other/x.jpg", noise(4))
    save(tmp_path / "tomato/Z/bad.jpg", noise(5))  # Z is not a grade
    counts, problems = scan(tmp_path)
    assert counts["tomato/A"] == 3 and counts["other"] == 1
    text = " | ".join(problems)
    assert "duplicate" in text and "too small" in text and "wrong folder" in text


def test_splits_keep_each_lot_in_one_split():
    lots = [f"L-{i}" for i in range(40) for _ in range(5)]  # 5 photos per lot
    s = assign(lots)
    assert set(s) == set(lots) and set(s.values()) == {"train", "val", "test"}
    assert assign(lots) == s  # same seed, same answer


def test_quality_gate_blur_dark_ok():
    sharp = Image.fromarray(noise(7).astype("uint8"))
    assert photo_issue(sharp) is None
    assert photo_issue(Image.new("RGB", (256, 256), (128, 128, 128))) == "photo_too_blurry"  # flat = no edges
    dark = Image.fromarray((noise(8) * 0.1).astype("uint8"))
    assert photo_issue(dark) in ("photo_too_dark_or_bright", "photo_too_blurry")


def test_build_labels_reads_crop_grade_and_lot_from_the_path(tmp_path):
    from ml.grading.scripts.build_labels import build
    for rel in ("tomato/A/L1__1.jpg", "tomato/A/L1__2.jpg", "mango/C/L9__1.jpg", "other/cat.jpg", "tomato/Z/bad.jpg"):
        save(tmp_path / rel, noise(1))
    rows, notes = build(tmp_path)
    by_file = {r["file"]: r for r in rows}
    assert by_file["tomato/A/L1__1.jpg"]["lot_id"] == by_file["tomato/A/L1__2.jpg"]["lot_id"] == "tomato-L1"
    assert by_file["mango/C/L9__1.jpg"]["grade"] == "C" and by_file["other/cat.jpg"]["grade"] == ""
    assert any("wrong folder" in n for n in notes) and any("own lot" in n for n in notes)
    assert len(rows) == 4


def test_import_public_maps_folders_skips_augmented_and_feeds_build_labels(tmp_path):
    import pytest
    from ml.grading.scripts.build_labels import build
    from ml.grading.scripts.import_public import import_public, parse
    src, raw = tmp_path / "src", tmp_path / "raw"
    for i, rel in enumerate(("Fresh/a.jpg", "Rotten/b.jpg", "Rotten/sub/b.jpg", "Fresh/augmented/a_1.jpg", "Junk/c.jpg", "Distractor/d.png")):
        save(src / rel, noise(i))
    counts = import_public("khatun", src, raw, parse(["Fresh=tomato/A", "Rotten=tomato/C", "Distractor=other"]))
    assert counts == {"tomato/A": 1, "tomato/C": 2, "other": 1}  # Junk and augmented skipped, name clash kept
    rows, notes = build(raw)
    assert sorted(r["file"] for r in rows) == [
        "other/khatun-d.png", "tomato/A/khatun-a__0.jpg", "tomato/C/khatun-b-1__0.jpg", "tomato/C/khatun-b__0.jpg"]
    assert not any("wrong folder" in n for n in notes)
    with pytest.raises(ValueError):
        parse(["Fresh=tomato/Z"])


def test_import_public_dedupes_drops_label_conflicts_groups_bursts_and_shrinks(tmp_path):
    from ml.grading.scripts.build_labels import build
    from ml.grading.scripts.import_public import MAX_SIDE, import_public, parse
    src, raw = tmp_path / "src", tmp_path / "raw"
    stamps = ("IMG_20230819_192101", "IMG_20230819_192130", "IMG_20230819_193500")  # 29 s apart, then 20 min
    for i, st in enumerate(stamps):
        save(src / "1st grade" / f"{st}.jpg", noise(i))
    (src / "1st grade" / "zz-copy.jpg").write_bytes((src / "1st grade" / f"{stamps[0]}.jpg").read_bytes())  # same grade: keep one
    save(src / "1st grade" / "clash.jpg", noise(50))
    (src / "2nd grade").mkdir()
    (src / "2nd grade" / "clash.jpg").write_bytes((src / "1st grade" / "clash.jpg").read_bytes())  # two grades: drop both
    save(src / "3rd grade" / "IMG_20230819_192101.jpg", np.zeros((MAX_SIDE + 200, 100, 3)) + noise(9)[:1, :1])  # tall photo
    counts = import_public("af", src, raw, parse(["1st grade=mango/A", "2nd grade=mango/B", "3rd grade=mango/C"]))
    assert counts == {"mango/A": 3, "mango/C": 1}
    rows, _ = build(raw)
    lots = {r["file"].split("/")[-1].split("__")[1]: r["lot_id"] for r in rows if r["grade"] == "A"}
    assert lots["IMG_20230819_192101.jpg"] == lots["IMG_20230819_192130.jpg"] != lots["IMG_20230819_193500.jpg"]
    assert max(Image.open(raw / "mango/C" / next((raw / "mango/C").iterdir()).name).size) == MAX_SIDE
