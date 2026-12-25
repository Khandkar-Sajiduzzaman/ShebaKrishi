# V1 selective grading and agent review

Use the original V1 grader.onnx from ShebaKrishi_Model_V1.zip. SHA256:
ceef41807e2cc8c9cfac1cb53eba7dcb55bf7a45a30ef81b2ec083e0cb1591d3.
Place it at backend/models/grader.onnx or set GRADER_MODEL_PATH to its
absolute path, then restart the backend. The code checks the hash; it will
not silently label a different model as V1. No model or real photos in Git.

V1 expects RGB 224×224 float32 NCHW, ImageNet mean/std, input image, and
outputs grade_probs (A,B,C) and crop_probs (tomato,mango,papaya,apple,other).
Temperature 2.914146900177002 is already embedded in grade_probs. Do not
apply softmax or temperature again.

## Review policy

- The existing quality gate runs first, unchanged.
- Review for grade uncertainty when the top two predictions, whichever they
  are, have a probability gap strictly below 25 percentage points
  (`ab_ambiguous` for A/B, `close_grades` for a pair with C). See "Any close
  pair" below. 25 points is the selected V1 validation threshold for A/B (lot-weighted F1 objective,
  maximum 30% additional review among eligible validation photos).
- Review if crop prediction is "other", disagrees with the recorded crop,
  or has confidence below 70%. The existing photo and crop checks stay.
- Otherwise accept the most likely grade. No extra minimum grade
  confidence floor.
  The agent still publishes the lot.
- Missing/broken model means manual review, with no invented probabilities.
- Example: A 48%, B 46%, C 6% → human review, A/B heatmaps.
  A 70%, B 25%, C 5% → AI accepts A. C 70%, A 15%, B 15% → AI accepts C.
  A 55%, B 30%, C 15% → AI accepts A (exactly 25 percentage points).
- The checker is a workflow status, not a second model confidence score.
- Review requires A/B/C selection, a reason and visual inspection
  confirmation in the UI. Only graded lots can publish. The decision,
  agent and reason are auditable. Wrong crop cannot be fixed by grade review;
  do not publish it. Retake behavior follows the existing state machine.

## Two Grad-CAM heatmaps

GET /api/v1/lots/{id}/gradcam is authenticated (owning hub agent or admin),
available only for pending V1 review with saved grade probabilities. It reads
the stored photo, performs a separate, lazy ONNX inference exposing the final
activation tensor (576 channels, 7×7), and checks the original predictions
match the recorded scores before generating the two class-specific maps.

For raw grade logit z_c = b_c + sum_k W_ck mean(F_k), the Grad-CAM channel
weight, the spatial average of dz_c/dF_kij, equals W_ck/(H*W).
Therefore ReLU(sum_k W_ck F_k) is the exact final-feature Grad-CAM
up to a positive factor that disappears during normalization. This uses the
original V1 parameters without a PyTorch checkpoint, training, or gradients
through ONNX Runtime. It relies on V1's verified linear head and global
average pooling; it is not a generic Grad-CAM implementation for arbitrary
models. The extra ONNX output is added in memory, not saved to disk.

Both PNG overlays use the model's 224×224 view and individually normalized
red intensity for positive class evidence. The 7×7 resolution is coarse;
colors are not a calibrated measure comparable across maps. No localized
positive signal means the UI states that, rather than fabricating a hotspot.
Maps illustrate image regions that support each grade; they cannot prove
which defect caused confusion or diagnose produce safety. A heatmap request
failure will not block the agent's review. No maps saved to the database or
filesystem; API response uses no-store caching.

## Integration

GET /lots/{id} now separates aiGradeResult from the final gradeResult.
GET /lots/{id}/photo returns the original photo to the same authorized roles.
The hub pages use real photos, farmers and API responses in API mode
(VITE_API_URL set) and retain demo behavior without an API URL. Existing
sk_token and useAuth adapter reused. No new schema, new grade, or changes to
pooling, pricing, forecasting, routing or payouts. If the photo store is
replaced by a cloud adapter, coordinate retrieval with P1. P4 should review
the frontend. Optional unrelated frontend repairs are separate.

## Calibration evidence and limits

Original V1 forced grade accuracy: 54.32% validation (132/243) and
67.64% test (209/309). Crop test accuracy 99.11%.

The contributor ran Calibrate_V1_AB_Gap.py with the original V1 ONNX
and split SHA256 34a132433b632ef4b8ee912535a134320f33aedd2c442026eb572bf8cb37a1e2.
The validation-only candidate sweep was 0–45 percentage points in one-point
steps. The selected gap (25 points) maximized lot-weighted F1 for detecting
A↔B label errors subject to a proposed 30% A/B-only review workload cap and
minimum five referred photos spanning two lots. Keep crop confidence >=70%.
The previously examined test split is descriptive, not a fresh holdout.

| Metric (photos, known crops only) | Validation | Test |
| --- | ---: | ---: |
| Known grade photos | 243 | 309 |
| Photo gate retake | 141 | 213 |
| Passed quality, crop check failed | 5 | 1 |
| Eligible for grade decision | 97 | 95 |
| A/B review | 28 | 17 |
| A/B review share of eligible | 28.87% | 17.89% |
| A/B errors detected (of eligible A/B errors) | 11/21 | 3/6 |
| Automatic grading coverage (of eligible) | 69/97 | 78/95 |
| Automatic grades correct | 53/69 | 61/78 |
| Automatic grade accuracy | 76.81% | 78.21% |
| B called A among automatic grades | 2 | 3 |
| C called A or B among automatic grades | 3 | 11 |
| Unknown automatic accepts (worst case declaration) | 0 | 0 |

Validation-only selection did not guarantee test improvement: among the 95
quality/crop-eligible test photos, forced grading got 75/95 (78.95%) correct
before A/B review, and 61/78 (78.21%) after. Of the 17 test A/B referrals,
only three were misclassified; 14 were already correct. The gap is an
uncertainty indicator, NOT a reliable prediction of error or a guarantee
of correct automatic grades. It catches about half of eligible A/B errors,
but does not prevent other confident errors. The photo gate rejects 68.9%
of known test images; calibrate it on sharp/blurry phone photos in the real
hub, not by choosing a blur threshold to inflate grade coverage. Additional
trader-verified bazaar lots are required for independent validation.

## Any close pair (25 Dec 2026)

V1 was rerun on the same split, rebuilt from AFruitDB (Mojumdar et al.,
Mendeley Data, CC BY 4.0). Forced accuracy came out at 54.7% validation and
67.3% test, within one or two photos of the figures above. Rounding differences
in the shrunken photos also move a few counts in the table below by 1 or 2.

| Photos that pass the photo gate | Validation (103) | Test (95) |
| --- | ---: | ---: |
| A/B rule only: graded automatically | 70 | 77 |
| A/B rule only: automatic grades correct | 77.1% | 77.9% |
| A/B rule only: C passed as A or B | 3 | 11 |
| Any close pair: graded automatically | 51 | 51 |
| Any close pair: automatic grades correct | 80.4% | 88.2% |
| Any close pair: C passed as A or B | 0 | 2 |

The hub agent therefore looks at about half of the photos instead of about a
quarter. The threshold stayed at 25 points and was not tuned on the test split,
but that split has been examined before, so treat 88% as optimistic until
trader-graded hub photos exist.

Also measured, and not worth shipping:

- A retrained, better regularised grade head on the same frozen backbone:
  53.9% validation, 68.6% test. Close-up tiles, earlier layers, colour
  statistics and a separate head per crop did not help either. V1 scores 93.6%
  on its own training photos, so the limit is the frozen backbone and the small
  number of shooting sessions. Fine-tuning the backbone needs a GPU.
- Loosening the blur gate: photos it rejects are graded much worse (41% against
  73% on validation, 62% against 79% on test). Keep it.

## Could more crops be graded? (25 Dec 2026, trial only)

Tried on AgriFreshNET (Risdin et al., Mendeley Data 42m5tb7yv9, CC BY 4.0),
fresh / semi-fresh / rotten read as A / B / C. Edited copies ("aug_") were left
out: 5,217 originals of 14,160 photos. New linear heads on V1's frozen features,
tested on capture days the head never saw.

| Crop | Correct on unseen days | Rotten passed as better |
| --- | ---: | ---: |
| Bitter gourd | 86% | 18% |
| Orange | 85% | 12% |
| Tomato | 84% | 17% |
| Banana | 83% | 11% |
| Pineapple | 80% | 14% |
| Brinjal | 70% | 10% |
| Papaya | 70% | 21% |
| Cucumber | 47% | 23% |

Banana and orange are the least certain: most days hold one grade only, so the
head may partly recognise the day. The blur gate would refuse 77% of the bitter
gourd and 74% of the brinjal photos. Nothing from this trial is in the app.
