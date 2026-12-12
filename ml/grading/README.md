# Photo grading (P3)

Goal: a model that looks at one lot photo and says grade A, B or C plus which crop it is, with a confidence.
Below the confidence threshold (0.70) the app does not guess; it asks the hub agent to retake the photo or grade by hand.

## Folder layout (the data is NOT committed; see `.gitignore`)

```
ml/grading/data/raw/tomato/A/L001__1.jpg      crop / grade / <lotid>__<photo number>.jpg
ml/grading/data/raw/tomato/A/L001__2.jpg      same lot, second photo (same lot_id L001)
ml/grading/data/raw/potato/B/L014__1.jpg
ml/grading/data/raw/onion/C/L022__1.jpg
ml/grading/data/raw/other/anything.jpg        not tomato/potato/onion (teaches the crop head to say "other")
```

Photos of the same physical lot must share the text before `__`. The train/validation/test split is made **by lot**,
so two photos of one lot never land on both sides (that would make the score look better than it is).

## Draft grading rules (P3 and one real trader must confirm before you label hundreds of photos)

| Grade | Rule of thumb |
|---|---|
| A | Uniform size and colour. Firm. Under about 5% of the surface blemished. No rot, cracks or cuts. |
| B | Some size or colour spread. Minor blemishes on about 5% to 20% of the surface. No rot. |
| C | More than about 20% blemished, or any rot, deep crack, cut, mould, or mixed ripeness in one lot. |

Crop notes (draft): tomato: cracks, green shoulders, soft spots. Potato: green skin, sprouts, cuts, scab.
Onion: sprouting, bruising, wet or rotten neck, double bulbs.
When two people disagree on a photo, write it down and ask the trader. Do not guess quietly.

## Workflow

1. Collect photos (your own, or openly licensed with the licence written in `DATA_SOURCES.md`). Never scrape copyrighted images.
2. `python -m ml.grading.scripts.check_dataset ml/grading/data/raw` until it prints no problems.
3. `python -m ml.grading.scripts.build_labels ml/grading/data/raw labels.csv`
4. `python -m ml.grading.scripts.make_splits labels.csv splits.csv`
5. Train on Colab with `ml/grading/train.py` (see PACK.md part 2B).
