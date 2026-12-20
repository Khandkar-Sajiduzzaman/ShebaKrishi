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
- Review for grade uncertainty only when A and B are the top two predictions
  AND their probability gap is strictly below 25 percentage points.
  This is the selected V1 validation threshold (lot-weighted F1 objective,
  maximum 30% additional review among eligible validation photos).
- Review if crop prediction is "other", disagrees with the recorded crop,
  or has confidence below 70%. The existing photo and crop checks stay.
- Otherwise accept the most likely grade, including A/B when the gap is
  at least 25 points, and B/C or A/C close cases. No extra minimum grade
  confidence floor: this is a deliberate throughput/accuracy tradeoff.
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
