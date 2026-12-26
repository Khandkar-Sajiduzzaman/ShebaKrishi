# ShebaKrishi (সেবাকৃষি)

A hub-assisted B2B marketplace that connects small farmers in Bangladesh directly with city buyers such as restaurants. Team entry for BUCC Aethermind 2026, category 2.1 Agriculture.

## Links

- Code: https://github.com/Khandkar-Sajiduzzaman/ShebaKrishi
- Live mockup: https://sheba-krishi-rho.vercel.app/
- Pitch deck (PDF): https://drive.google.com/file/d/1Erpl_blr6Igu5UYL_SX6rCB1UAu56CsQ/view?usp=sharing
- Demo video (YouTube, unlisted): https://youtu.be/0oxzKfSxO0U

## The problem

A Dhaka restaurant pays ৳52 for a kilo of tomatoes. The farmer who grew them gets ৳30. The other ৳22 goes to three layers of middlemen: the faria (village collector), the bepari (trader) and the aratdar (wholesale commission agent). Small farmers rarely know the fair price on the day they sell, and they have no direct route to city buyers.

## How ShebaKrishi works

1. The farmer checks today's fair price and a 7-day forecast, then brings the produce to a village collection hub.
2. The hub agent weighs the lot, takes a photo, and an AI model grades its quality.
3. A city buyer orders graded produce. The order is pooled from lots of several farmers, so a 200 kg order can come from four of them.
4. A van collects from the hubs on an optimised route and delivers to the buyer. Each farmer is paid for their share by bKash.

With ShebaKrishi the same kilo of tomatoes pays the farmer ৳40 and costs the buyer ৳46. The ৳6 between them covers the hub (৳1), delivery (৳2) and the platform (৳3).

## SDG

UN Sustainable Development Goal target 2.3: double the agricultural productivity and incomes of small-scale food producers.

## Build status

Round 1 contained a static mockup only; backend and AI work started Dec 11, 12:00 PM. `backend/` holds the FastAPI API (login, lots, offers, orders, price forecast, delivery routing) and its tests. Run it with `cd backend`, `python -m venv .venv`, `.venv\Scripts\pip install -r requirements.txt`, `.venv\Scripts\pytest`.

`VITE_API_URL` is required: every screen reads the live API after login, and there is no sample-data mode. Farmer screens read themselves aloud: with the ready-made clips in `frontend/public/voice` (made by `frontend/scripts/make_voice.py`), and with the device's own Bangla voice only when the clips cannot play.

## Screens

| Route | Role | What it shows |
| --- | --- | --- |
| `/` | Overview | Five scenes made of 3D crops that burst apart and form the next one as you scroll (three.js in a web worker, sharpness adapts to the device; one scroll, swipe or arrow key always ends on a whole scene; still pictures where WebGL is off or too slow, on 2G or Data Saver, and with reduced motion), the ৳52 vs ৳30 price ladder, and a link into each role |
| `/register` | New buyer | Sign-up with phone code, business name, address and map location. Farmers are registered by a hub agent on `/hub`, hub agents by the admin on `/admin` |
| `/farmer` | Farmer | Today's fair price against the paikar offer, sell or hold advice, 7-day price forecast, nearest hub, and an "I want to sell" button that tells the hub |
| `/farmer/lots` | Farmer | Earnings over the last 30 days and each lot with its grade, status and gain over the paikar price |
| `/hub` | Hub agent | Today's hub totals and the form to record a new lot: farmer, crop, weight and photo |
| `/hub/lots/:lotId` | Hub agent | The AI quality grade for a lot, with confidence, the checks the model made and the price for that grade |
| `/buyer` | Buyer | Catalogue of graded produce from the hubs, filterable by crop and grade, with prices against Dhaka wholesale |
| `/buyer/orders/:orderId` | Buyer | Delivery run on a map, order timeline, the farmer lots pooled into the order, and the payment split |
| `/admin` | Admin | Network figures, farmer price against paikar over time, model targets, delivery runs and hubs |

Farmer and hub screens are in English and Bangla; use the language switch in the header. Buyer and admin screens are in English, with translated navigation.

## Planned architecture (final round)

On `main` today: the price forecast, photo grading, order pooling, delivery routing and the API. Not on `main` today: real farmer payouts through bKash (the demo uses a payment simulator). Check this line against `main` before every release.

- Price forecast: LightGBM trained on daily price data from the Department of Agricultural Marketing (DAM), used for a price series only when it clearly beats two simple methods ("same as today", "same weekday last week") on that series. On real DAM retail prices in 2026 "same as today" won: `ml/forecast/eval_report.md`.
- Photo grading: MobileNetV3 with transfer learning, grading lots A, B or C from a hub photo.
- Order pooling and routing: an assignment step that pools farmer lots into buyer orders, and vehicle routing with Google OR-Tools.
- Farmer payouts through bKash.
- A backend API and database behind the screens, replacing the sample JSON screen by screen.

## Run locally

Requires Node.js.

```
cd frontend
npm install
npm run dev
```

Build for production:

```
npm run build
```

The output goes to `frontend/dist`.

Run the tests (Vitest and React Testing Library, in jsdom):

```
npm test
```

They cover every route, the language switch and each role's interactions (lot form validation, grading, catalogue filters and quantity checks, delivery confirmation).

## Deploy on Vercel

1. Import this repository in Vercel.
2. Set Root Directory to `frontend`.
3. Set Framework Preset to Vite. The defaults (`npm run build`, output `dist`) are correct.

`frontend/vercel.json` serves `index.html` (with the home page's first picture in it) at `/` and rewrites every other path to `app.html`, the same page without the picture, so routes such as `/hub/lots/L-1048` load directly. For Netlify, `frontend/public/_redirects` does the same.

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Mahir Abrar Hasan | Team Leader | https://github.com/MahirSinthia007 |
| MALIHA BINTE SHAMIM | UI/UX Designer & Frontend Developer  | https://github.com/mabishaaaa |
| Khandkar Sajiduzzaman | Technical Lead & AI Developer | https://github.com/Khandkar-Sajiduzzaman |
| Arfa Anjum Rusba | Media, Video & Content Creator | https://github.com/Rusbaa |

## AI tool disclosure

Claude Code (Anthropic) was used to help write the mockup code and copy, and the backend skeleton in `backend/` (started Dec 11). The team reviewed and edited everything.

- Maliha (P2): used Claude to draft the price importer and forecast baseline, and Antigravity to help complete LightGBM forecasting, OR-Tools routing, and tests; I ran, tested and reviewed everything myself.
- Arfa (P4): used Claude Code to help write the frontend (login, role guard, live farmer and hub screens, Bangla translation, touch and focus polish); I ran, tested and reviewed it myself.

Open-source libraries used (see `frontend/package.json`, `backend/requirements.txt` and `ml/requirements.txt`):

- FastAPI, Uvicorn, SQLAlchemy, Alembic, psycopg, pydantic-settings, PyJWT, python-multipart (backend)
- Google OR-Tools (delivery routing); LightGBM, pandas, scikit-learn, NumPy, Pillow (price forecast and photo checks)
- ONNX Runtime and onnx (photo-grade inference and Grad-CAM explanations); MobileNetV3-Small from torchvision, trained on Google Colab
- pytest and httpx (backend tests)

- React and React DOM
- React Router
- three.js (home page, loaded after the page; not on weaker phones)
- Vite
- Tailwind CSS
- Recharts
- Leaflet and react-leaflet
- lucide-react
- clsx
- tailwind-merge
- Vitest, Testing Library and jsdom (tests only)

Training datasets, with licences and photo counts per source, are listed in `ml/grading/DATA_SOURCES.md`:

- AFruitDB, "A Dataset of Common Asian Fruits for Quality Grading and Biodiversity Research" (Mendeley Data), Mojumdar et al. — CC BY 4.0. Apple, mango, papaya and tomato, 1st/2nd/3rd grade mapped to A/B/C.
- Kaggle "Fruit Images for Object Detection", Muhammed Buyukkinaci — CC0. Banana and orange, used as an "other" class.
- Price history: DAM daily wholesale bulletins (market.dam.gov.bd), imported with `python -m app.market.dam`. Only tomato has a DAM series today; mango, papaya and apple prices are estimates from news reports. The demo database is filled with synthetic DAM-style prices, not market data.
- DAM-Data (R. Chowdhury and N. F. Aurna, [doi:10.5281/zenodo.24654950](https://doi.org/10.5281/zenodo.24654950)), CC BY 4.0; source reports by the Department of Agricultural Marketing, Bangladesh. Daily retail prices, used only to test the price forecast and set its low-high range. The file is not in this repository.

Map tiles © OpenStreetMap contributors. Fonts: Anek Bangla and Hind Siliguri, from Google Fonts.

## Note on earlier work

The colour palette was adapted from the team's earlier project AgriSync. No AgriSync code is reused. This is pending confirmation from the organisers.

## Photo and voice credits

- Crop photos (`frontend/src/assets/crops`), Unsplash licence, studio photos not taken in Bangladesh: Gabriel Mihalcea (tomato, ksVCLx3jJ5Y), Becky Mattson (mango, 7iLlgS5o09c), Antonio Castellano (whole papaya, ICIjDKVIOd0), Isaac N.C. (cut papaya, XEhf32GjdnU), Amit Lahav (apple, rxN2MRdFJVg). Cut out by `frontend/scripts/make_crop_photos.py`.
- Screen headers (`frontend/src/assets/heads`), Pexels licence, all taken in Bangladesh: Masudar Rahman (36848619), Ferdous Hasan (34740056), Sadat Ahmed (33083467), Mahmudul Hasan (40813259), mas @sayek (34964890).
- 3D crops on the home page (`frontend/src/assets/story/crops.glb`): apple, lime, onion and potato made from Poly Haven models (CC0): food_apple_01, food_lime_01, yellow_onion, sweet_potato. Every other shape is drawn in code (`frontend/src/lib/cropShapes.js`, `cropProps.js`). `frontend/public/story` holds stills of the same scenes.
- Fonts (`frontend/src/assets/fonts`): Anek Bangla and Hind Siliguri, SIL Open Font License 1.1.
- Voice clips: "Bangladeshi Bangla TTS: VITS", Emtiaz Uddin Ahmed, 2025, Apache-2.0, https://huggingface.co/EMTIAZZ/bangladeshi-bangla-tts-vits. A computer voice, not a recording of a person.

## License

MIT. See [LICENSE](LICENSE).
