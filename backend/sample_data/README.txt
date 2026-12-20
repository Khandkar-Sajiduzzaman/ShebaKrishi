DAM price source notes (P2)
============================

Source inspected: https://market.dam.gov.bd (Department of Agricultural Marketing, Bangladesh)
Date inspected: 2026-12-12

Verified pages & form endpoints:
- https://market.dam.gov.bd/?L=E (English portal)
- https://market.dam.gov.bd/market_daily_price_report
- https://market.dam.gov.bd/commodity_wise_report
- https://market.dam.gov.bd/price_graphical_report

Verified commodity names from `<select id="Commodity_id">` on `/commodity_wise_report`:
- `981|Tomato` -> mapped to `tomato`
- `942|Potato (Local) ` (plus `943|Potato (Local) - New`, `944|Potato (Holland) - White`,
  `946|Potato (Holland) - Red (Old)`, `947|Potato (Holland) - Red`) -> mapped to `potato`
- `831|Onion-local` (plus `833|Onion (New)`) -> mapped to `onion`

Verified price types (`<select id="PriceType_id">`):
- `5|Wholesale`
- `4|Retail`
- `3|Growers`

Verified districts in Dhaka division (`POST /get_district_list_eng` with `data_id[]=1|Dhaka`):
- `1|Dhaka`
- `6|Manikgonj`

Note on `dam_sample.csv`:
`dam_sample.csv` is synthetic sample data in the 6-column CSV schema (`date,market,commodity,price_type,min,max`)
used only for smoke-testing `python -m app.market.dam`. Never present it as real DAM market history.
