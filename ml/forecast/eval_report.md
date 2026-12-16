# Price Forecast Rolling-Origin Evaluation Report

| Series | Model | h1 | h2 | h3 | h4 | h5 | h6 | h7 | Mean MAPE | Beats Naive? |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| manikganj/tomato | lgbm | 0.60% | 0.90% | 1.36% | 1.67% | 1.17% | 0.56% | 0.54% | 0.97% | Yes |
| manikganj/tomato | seasonal_naive | 1.52% | 1.51% | 1.51% | 1.51% | 1.50% | 1.50% | 1.50% | 1.51% | - |
| manikganj/tomato | last_value | 2.52% | 4.19% | 5.21% | 4.92% | 3.85% | 2.21% | 1.50% | 3.49% | - |

_Note: Evaluated over 90 rolling origins on a 180-day synthetic seasonal+trend tomato series (honest baseline comparison; replace with 97+ days of exported DAM history once collected)._
