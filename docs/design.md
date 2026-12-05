# ShebaKrishi design notes

How the Round 1 mockup in `frontend/` looks and is organised. Tokens are defined once in `frontend/src/index.css` (Tailwind v4 `@theme`) and used as Tailwind classes such as `bg-field` or `text-khata`. Shared components are in `frontend/src/components/ui.jsx`.

## Colour

Colour carries meaning. Each accent stands for one party in the trade, so a reader can tell who gains and who loses without reading the labels.

### Accents

| Token | Hex | Use |
| --- | --- | --- |
| `field` | `#0e5a3a` | Field green. The primary colour: the product, its actions (primary buttons, active tabs, focus outlines), the farmer's base price, Grade A |
| `field-2` | `#0a4630` | Hover state for field buttons |
| `leaf` | `#dcebdd` | Light field tint, for neutral positive notes such as "sell now" |
| `mustard` | `#f2c230` | Money the farmer gains over the middleman price, and nothing else |
| `mustard-tint` | `#fbf0c7` | Background behind farmer-gain figures |
| `mustard-ink` | `#6b4e00` | Readable text colour for farmer-gain figures, such as the per-lot gain on My lots |
| `khata` | `#b4342a` | Khata red, after the red ledger book. What middlemen take, losses and defects |
| `khata-tint` | `#f6e1de` | Background for khata stamps |
| `river` | `#2f5d8a` | River blue. The buyer: buyer savings against Dhaka wholesale, the buyer's map marker |
| `river-tint` | `#e0e9f2` | Background for river stamps |

### Neutrals

| Token | Hex | Use |
| --- | --- | --- |
| `paper` | `#f3f5ef` | Page background |
| `paper-2` | `#e8ece3` | Hover background for secondary and ghost controls |
| `line` | `#d3dacb` | Rules, borders, chart grid lines |
| `ink` | `#1e2b22` | Body text and headings; the active role pill in the header |
| `ink-2` | `#4a5a4e` | Secondary text |
| `ink-3` | `#6f7d72` | Labels, captions, footer, chart axes |

Cards and form fields sit on white (`bg-white`) against the paper background.

The price ladder on the home page shows the rule in one picture: the farmer's ৳30 in field green followed by three khata-red segments for the faria, bepari and aratdar; then the farmer's ৳40 as ৳30 field green plus ৳10 mustard, small grey segments for hub, van and platform, and a dashed river-blue segment for the ৳6 the buyer saves.

Charts and the Leaflet map cannot read CSS variables, so they repeat the hex values (`ForecastChart.jsx`, `RouteMap.jsx`, `AdminDashboard.jsx`). Change a colour in both places.

### Exceptions to the mustard rule

Two uses of mustard are not farmer gain, and are kept on purpose:

- Grade B (`GradeMark` and the grade probability bar in `/hub/lots/:lotId`), because grades need three distinct colours and A and C already use field and khata.
- The square in the logo, which is the brand mark.

Fixed on 2026-12-05: the grading scan line is now field green, admin "Target" stamps are plain, the buyer's price-rise tip and the current step on the order timeline are river blue, hub markers on the route map are white with a field-green ring, and a grading check that did not pass uses khata red.

## Type

| Role | Font | Notes |
| --- | --- | --- |
| Body (`font-sans`) | Hind Siliguri, weights 400 to 700 | Covers Bangla and Latin in one face |
| Display (`font-display`) | Anek Bangla, variable width 75 to 125, weights 400 to 800 | Headings, prices, grade letters. Set slightly condensed with `font-stretch: 88%` |

Both are loaded from Google Fonts in `frontend/index.html`, with system sans-serif fallbacks.

Taka amounts use the `Money` component: display face, tabular figures, a smaller ৳ sign and an optional "/kg" unit. In Bangla, numbers are shown in Bangla digits (১,২৫০), grouped the South Asian way.

## Layout

- Ledger, not dashboard. Content is laid out as ruled sections (`Section`): a hairline rule on top, a heading, an optional aside on the right, then the content. Lists are separated by rules (`divide-y`), and figure rows by vertical rules, like columns in a ledger.
- Cards only for real objects. `Card` (white, 10px radius, line border) is used for things that exist in the world, such as a lot, a receipt or the price ladder, never as decoration around a page section.
- Stamps for status. Small bordered labels (`Stamp`) in the accent that matches the meaning: plain, field, mustard, khata or river.
- Grades are a solid square with the letter: A field green, B mustard, C khata red.
- Two widths. Farmer and hub screens are phone-first and capped at `max-w-md`, because they are used on a phone at the farm or the hub. Buyer, admin and the home page use `max-w-6xl`.
- Large touch targets on the hub form (48px fields, full-width segmented crop picker, full-width primary button).
- Motion is limited to the grading scan line, and it stops under `prefers-reduced-motion`.
- Choice rows (`Segmented`) are toggle buttons in a labelled group (`role="group"`, `aria-pressed`), not tabs, because they filter content in place rather than switch panels.
- Grade marks have `role="img"` so the "Grade A" label reaches screen readers.
- Every page has a "Skip to content" link as the first focusable element.
- Forms check their input in the page and say how to fix it next to the field: weight on `/hub` must be 1 to 2,000 kg; buyer quantity must be 10 kg steps within the stock on offer.
- Pages load as separate chunks (`React.lazy` in `App.jsx`), so the farmer screens never download the delivery map.

## Information architecture

### Routes

| Route | Role | Page |
| --- | --- | --- |
| `/` | none | Overview: price ladder, the four demo steps, a row for each role |
| `/farmer` | Farmer | Prices: fair price, advice, 7-day forecast, nearest hub |
| `/farmer/lots` | Farmer | My lots: 30-day earnings and lot history |
| `/hub` | Hub agent | New lot: hub totals and the lot form |
| `/hub/lots/:lotId` | Hub agent | Last grade: AI grade result and price |
| `/buyer` | Buyer | Catalogue of graded produce |
| `/buyer/orders/:orderId` | Buyer | Order tracking: route map, timeline, pooled lots, payment split |
| `/admin` | Admin | Dashboard: network figures, models, runs, hubs |

Any other path redirects to `/`.

### Header

Every page shares one shell (`AppShell.jsx`) with a sticky header:

- Logo and name on the left, linking home, with a small "mockup" tag. The name follows the language (ShebaKrishi or সেবাকৃষি).
- Role switcher: Farmer, Hub agent, Buyer, Admin. Each opens that role's first page. The current role is a dark ink pill.
- Language switch (English / বাংলা). The choice is kept in `localStorage`. Farmer, hub and home screens are fully bilingual; buyer and admin screens are English with translated navigation.
- Per-role sub-tabs in a second row, shown when a role has more than one page: Farmer has Prices and My lots, Hub agent has New lot and Last grade, Buyer has Catalogue and Orders. Admin has one page, so no second row. The active tab is underlined in field green.

### Demo path

Role pages end with a full-width ruled "Next in the demo" link to the next step, so a judge can walk the whole story without the header:

`/farmer` (and `/farmer/lots`) → `/hub` → `/hub/lots/L-1048` → `/buyer` → `/buyer/orders/ORD-2291` → `/admin` → back to `/`

Two pages have no "Next" link: the home page, which starts the path with its own buttons and the four numbered steps, and `/hub`, where submitting the lot form ("Grade this lot") is the step forward.

### Footer

Every page carries the same footer: a note that this is a static Round 1 mockup and that names, prices, grades and forecasts are sample data, and a line stating the target, UN SDG 2.3 (incomes of small-scale food producers).
