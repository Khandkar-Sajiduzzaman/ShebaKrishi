# Price forecast: results on real Bangladesh prices

Data: DAM-Data (R. Chowdhury and N. F. Aurna, doi:10.5281/zenodo.24654950, CC BY 4.0), daily **retail** prices published
by the Department of Agricultural Marketing. Midpoint of the lowest and highest price, taka per kg, per division.
Crops: tomato, mango, apple, green papaya. Rolling origin: each forecast sees only prices up to its own day.
A forecast is scored only on days when DAM really published a price. Numbers are mean absolute percent error.

## 2026 (1,790 forecast days, all four crops)

| Method | 1 day | 2 | 3 | 4 | 5 | 6 | 7 days | Mean |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Same as today | 2.27 | 3.99 | 5.09 | 5.78 | 6.65 | 7.78 | 8.58 | **5.73** |
| Same weekday last week (the old default) | 8.70 | 8.58 | 8.57 | 8.92 | 8.97 | 8.83 | 8.58 | 8.74 |

Mean by crop, "same as today": tomato 8.39, mango 8.16, green papaya 6.83, apple 1.25.

## LightGBM

| Test | LightGBM | Same as today | Same weekday |
|---|---:|---:|---:|
| Per-series model in `model.py`, every third day of 2026 (322 days) | 8.13 | 5.01 | 7.40 |
| One model pooled over 25 vegetables and fruits, Oct-Dec 2025, best of 4 settings | 3.40 | 3.27 | - |

So the job uses LightGBM for a series only when it beats both simple methods there by at least 5 percent.

## What the app now does (`backend/app/market/baselines.py`)

Run as shipped on every 2026 day with at least 11 days of history: mean error 5.94 percent. The low-high range held the
real price 81 to 85 percent of the time (goal: 80) and is 24 percent of the price wide.
The old range held it 78 to 79 percent of the time and was 30 percent wide.

"Same as today" never predicts a rise, so the app says "sell" unless LightGBM or a proven weekly pattern shows a gain.
The old rule said "wait" on 320 of 1,790 days; the price then rose on 17 percent of them and fell on 9 percent.

## Limits

- These are retail prices. Farmers here are paid from wholesale prices, for which no open daily history was found.
- The data has gaps: nothing usable for 2022, and 2025 is the only complete year.
- DAM prices are officers' quotations and often repeat unchanged for days.
