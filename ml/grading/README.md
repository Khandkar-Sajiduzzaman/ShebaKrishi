# Photo grading (P3)

Goal: a model that looks at one lot photo and says grade A, B or C plus which crop it is, with a confidence.
Below the confidence threshold (0.70) the app does not guess; it asks the hub agent to retake the photo or grade by hand.

## Folder layout (the data is NOT committed; see `.gitignore`)

```
ml/grading/data/raw/tomato/A/L001__1.jpg      crop / grade / <lotid>__<photo number>.jpg
ml/grading/data/raw/tomato/A/L001__2.jpg      same lot, second photo (same lot_id L001)
ml/grading/data/raw/mango/B/L014__1.jpg
ml/grading/data/raw/papaya/C/L022__1.jpg
ml/grading/data/raw/apple/A/L030__1.jpg
ml/grading/data/raw/other/anything.jpg        not tomato/mango/papaya/apple (teaches the crop head to say "other")
```

Photos of the same physical lot must share the text before `__`. The train/validation/test split is made **by lot**,
so two photos of one lot never land on both sides (that would make the score look better than it is).

## Grading rules (follow the AFruitDB definitions, so our own photos match the public ones)

AFruitDB grades by freshness, not by size. P3 and one real trader must confirm before you label our own photos.

| Grade | AFruitDB name | Rule of thumb |
|---|---|---|
| A | 1st grade | Fully fresh: firm, even colour, no visible damage. |
| B | 2nd grade | Minor imperfections: small blemishes or bruises, still sound. |
| C | 3rd grade | Seriously rotten or damaged: soft, mouldy, cracked or leaking. |

Crop notes (draft): tomato: cracks, green shoulders, soft spots. Mango: black spots, shrivelled skin, soft patches. Papaya: soft or sunken patches, mould, split skin. Apple: bruises, wrinkled skin, brown rot.
When two people disagree on a photo, write it down and ask the trader. Do not guess quietly.

## Workflow

1. Collect photos (your own, or openly licensed with the licence written in `DATA_SOURCES.md`). Never scrape copyrighted images.
   Public CC BY 4.0 photos (AFruitDB, see `DATA_SOURCES.md`): the download is a zip with a second zip inside (`Fruits Grade.zip`). Unzip both into one empty folder. You get `Fruits Grade\Fruit grade\<Crop>\1st grade|2nd grade|3rd grade`. Run the import once per crop, on that crop's folder (here the folder is `C:\dl\afruitdb`), so grades never mix between crops:
   `python -m ml.grading.scripts.import_public afruit-mango "C:\dl\afruitdb\Fruits Grade\Fruit grade\Mango" ml/grading/data/raw "1st grade=mango/A" "2nd grade=mango/B" "3rd grade=mango/C"`
   `python -m ml.grading.scripts.import_public afruit-apple "C:\dl\afruitdb\Fruits Grade\Fruit grade\Apple" ml/grading/data/raw "1st grade=apple/A" "2nd grade=apple/B" "3rd grade=apple/C"`
   `python -m ml.grading.scripts.import_public afruit-papaya "C:\dl\afruitdb\Fruits Grade\Fruit grade\Papayas" ml/grading/data/raw "1st grade=papaya/A" "2nd grade=papaya/B" "3rd grade=papaya/C"`
   `python -m ml.grading.scripts.import_public afruit-tomato "C:\dl\afruitdb\Fruits Grade\Fruit grade\Tomatoes" ml/grading/data/raw "1st grade=tomato/A" "2nd grade=tomato/B" "3rd grade=tomato/C"`
   Do not import the `Banana` and `Burmese_grape` folders. The importer skips "augment" folders, drops exact duplicates and photos filed under two grades (3 mango pairs), groups photos taken within 60 seconds into one lot, and shrinks big photos. It prints how many photos landed in each crop/grade.
   Distractor photos: `Folder=other`. Use ONE source per crop. Do not mix our own photos into the same crop/grade folders as the training set: keep them as the test set (see DATA_SOURCES.md).
2. `python -m ml.grading.scripts.check_dataset ml/grading/data/raw` until it prints no problems.
3. `python -m ml.grading.scripts.build_labels ml/grading/data/raw labels.csv`
4. `python -m ml.grading.scripts.make_splits labels.csv splits.csv`
5. Train on Colab with `ml/grading/train.py` (see PACK.md part 2B).
6. Put the model into the app (below).

## Using the trained model in the app

The model file is never committed (`*.onnx`, `*.onnx.data` and `*.pt` are in `.gitignore`). To use it:

1. Train on Colab. `train.py` writes `grader.onnx`, `grader.pt` and `meta.json` into `out/`. Download them.
   To re-export later without training again (`grader.pt` and `meta.json` in the same folder):
   `python -m ml.grading.export_onnx --weights out/grader.pt --out out/grader.onnx`. It needs torch, torchvision,
   onnx, onnxruntime and, with new torch versions, `onnxscript`. It prints `onnx matches torch: True` when the file is sound.
2. Put `grader.onnx` somewhere on the machine that runs the backend, for example `backend/models/grader.onnx`
   (a folder you create yourself). If a `grader.onnx.data` file was written next to it, copy that too.
3. Set `GRADER_MODEL_PATH` in `backend/.env` (or as an environment variable), then restart the server:
   `GRADER_MODEL_PATH=models/grader.onnx`
4. Check the server log at start-up of the first grading: `loaded grading model onnx-1a2b3c4d from ...`.
   A line `cannot use the model` or `GRADER_MODEL_PATH is not set` means the app grades with the colour rules
   (`heuristic-1`) instead. Each lot stores the model version that graded it.

Preprocessing is done by the backend (`backend/app/lots/onnx_model.py`), not inside the file: resize to 224x224
(bilinear), scale to 0-1, subtract the ImageNet mean, divide by the ImageNet standard deviation. It must match
`Photos` in `train.py`. The model must output probabilities (softmax inside the file, as `train.Export` does), not raw scores:
the backend refuses a file that does not.
The Docker image copies only `backend/`, so a deployed server needs the model file mounted or copied in, and onnxruntime
(`backend/requirements.txt` has it).

## MobileNetV3-Small — V1 Training Results

### Dataset
- Total images: 2,224
- Estimated lots: 314
- Training: 1,619
- Validation: 269
- Testing: 336
- Lot overlap: None detected

### Training
- Architecture: MobileNetV3-Small
- Method: Transfer learning
- Epochs: 8
- Best epoch: 7
- Platform: Google Colab

### Results

| Metric | Validation | Test |
|---|---:|---:|
| Crop accuracy | 97.77% | 99.11% |
| Crop macro-F1 | 97.78% | 99.25% |
| Grade accuracy | 54.32% | 67.64% |
| Grade macro-F1 | 58.77% | 69.22% |

### Model Export
- ONNX export successful.
- ONNX and PyTorch prediction agreement verified by the training notebook.
- Temperature calibration completed.

### Limitations
- Grade B is frequently misclassified as Grade A.
- Training shows signs of overfitting.
- Unequal estimated lot sizes limit balanced evaluation.
- Real-world bazaar photograph evaluation remains pending.

### Future Improvements
- Gradual backbone unfreezing.
- Higher image resolution.
- Class and lot-aware loss weighting.
- Improved quality grading generalization.
