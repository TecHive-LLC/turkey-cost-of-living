# Türkiye cost of living

A calculator for what a household would spend each month in 20 Turkish cities. It uses each day's supermarket prices, current rent listings, furniture prices from several sellers, and local tariffs. The interface is in English, Turkish and Arabic, and Arabic reads right to left.

**Live site:** https://techive-llc.github.io/turkey-cost-of-living/

Cities: Adana, Ankara, Antalya, Bolu, Bursa, Denizli, Diyarbakır, Düzce, Eskişehir, Gaziantep, İstanbul, İzmir, Kayseri, Kocaeli, Konya, Mersin, Sakarya, Samsun, Şanlıurfa, Trabzon. They are listed in `config/cities.json`.

## Pages

- **Calculator** (`index.html`). Pick a city and add the people in the household, then go through food, housing, bills, school, other spending and setting up the home. The receipt on the side keeps the running total; on phones, the total stays at the bottom of the screen.
- **Compare cities** (`prices.html`):
  - the same family's food basket and rent in every city
  - the basket at each supermarket chain
  - furniture prices by seller
- **Sources** (`sources.html`). When each source last updated, every curated figure with its status and link, and each city's own figures.
- **How it works** (`method.html`). How each part of the total is worked out, the assumptions, and what is missing.

## What the calculator does

- **Household.** Add each person with their age and sex. Children can also have a school or childcare choice. Ages drive food quantities, bedrooms, beds, school costs and transport passes.
- **Food and groceries.** A basket of 37 staples, priced from BİM, A101, ŞOK, Migros, CarrefourSA, Hakmar and Tarım Kredi stores near the centre of the chosen city. You can use all stores or a single chain, switch to national figures (the median across the 20 cities), and type in your own price for any item.
- **Rent.** Taken from current Emlakjet listings for the city, by district and flat size (1+0 to 4+1). The size is suggested from the household. The deposit, the agent fee (one month's rent plus 20% VAT) and the building fee (aidat) are included. There is a one-year increase projection based on CPI.
- **Bills and transport.** Electricity (two tiers), natural gas, the city's water tariff, internet, phones, the city's transit pass and an optional car.
- **School and childcare.** Per child, with each city's private school and nursery fees.
- **Setting up a home.** Beds, wardrobes, sofa, white goods and kitchenware, sized to the household:
  - There are four tiers: budget, standard, premium, and second-hand.
  - You can pool all sellers or use one.
  - The cost can be spread over 6–48 months.
  - Each item has a **Check prices** panel. It shows the products its price is based on, with links, plus search links at Akakçe, IKEA, İstikbal, Bellona, Doğtaş, Koçtaş, Trendyol and Hepsiburada. It also has second-hand search links for sahibinden, letgo and Facebook Marketplace in the chosen city.
- **Comparison.** Your total next to the TÜRK-İŞ hunger and poverty lines, Numbeo's Türkiye family estimate and the net minimum wage.
- **Currencies.** Totals can be shown in 15 currencies. Rates come from TCMB, with live rates from open.er-api.com.
- **Exports.**
  - A PDF report.
  - An Excel workbook with live formulas: the inputs are the blue cells, and changing them recalculates the totals.
  - A JSON file that you can import again later to continue. Files saved by the earlier Düzce-only version still open.
- **Share link.** The whole calculation, city included, is compressed into the link (`#s=…`). Nothing is stored on a server. Your browser also keeps your last calculation and your language and currency.

Every figure carries a low, typical and high value:
- Low is the cheaper quartile of shelf prices or listings.
- Typical is the median.
- High is the dearer quartile.

## Data sources

| Area | Source | How it's collected |
|---|---|---|
| Food and household goods | [marketfiyati.org.tr](https://marketfiyati.org.tr) (the official market-price portal) | Daily per city, `scripts/fetch/marketfiyati.mjs` |
| Rent | [Emlakjet – kiralık daire](https://www.emlakjet.com/kiralik-daire/) | Daily per city, `scripts/fetch/emlakjet.mjs` |
| Furniture and appliances | [Akakçe](https://www.akakce.com) category lists, [IKEA Türkiye](https://www.ikea.com.tr) reference products, [İstikbal](https://www.istikbal.com.tr), [Bellona](https://www.bellona.com.tr) and [Doğtaş](https://www.dogtas.com) category pages | Daily, `scripts/fetch/furniture.mjs` |
| Exchange rates | [TCMB today.xml](https://www.tcmb.gov.tr/kurlar/today.xml), with [open.er-api.com](https://open.er-api.com) for other currencies | Daily, plus a live fetch in the browser |
| Hunger and poverty lines, inflation, minimum wage, spending shares | TÜRK-İŞ, TÜİK, ÇSGB | Curated, `public/data/benchmarks.json` |
| Electricity, gas, fuel, phones | EPDK/Endeks24, BOTAŞ, operator tariffs | Curated, `public/data/utilities/national.json` |
| Water, transit pass, internet, private school, nursery, aidat | City water utilities and municipalities, news reports, Numbeo | Curated per city, `public/data/utilities/<city>.json` |

Furniture is pooled across sellers. Each seller adds at most 12 products, spread over its price range, so a long Akakçe list does not outweigh IKEA's three reference products. Koçtaş, Trendyol, Hepsiburada, Vivense, sahibinden, letgo and Facebook block automated reading, so they appear only as search links.

Each curated value has a `status` field:
- `official`: published by the authority.
- `estimate`: derived from a secondary source.
- `not_found`: no figure was found; the value is empty.

Where a city has no water or transit figure, the national estimate in `utilities/national.json` (`*_fallback`) is used and marked in the app.

### Known gaps

- **Clothing, personal care, leisure, eating out and "other"** have no reliable city source. They start at zero, are flagged in the receipt, and are left out of the total until you enter them.
- **Health** is estimated from food spending, using TÜİK's 2025 spending shares (health 2.2%, food 17.3%).
- **Second-hand furniture** is a share of the standard price (50% by default, adjustable). Second-hand sites block automated reading, so the search links are there to check real listings.
- **Bread.** Market data covers packaged loaves only. Bakery bread is usually cheaper, so enter your bakery's price per kg.
- **Natural gas** uses the BOTAŞ residential price plus VAT. Local distribution charges are not included, so treat it as a lower bound.
- **Aidat** is published for very few cities. Where none was found, it starts at 0.
- **marketfiyati.org.tr** rate-limits bursts of requests. If a city fails on a given day, the site keeps that city's last good prices and marks them as old.

## How the household is modelled

- **Food quantities.** The basket is set per adult man per month and scaled by age and sex. The factors follow FAO/WHO/UNU (2004) energy requirements, for example:
  - a 4-year-old is about 0.5
  - a teenage boy is about 1.1
  - pregnancy adds 0.15

  Staples that don't scale with appetite, such as cleaning products, are priced per person or per household instead. Nappies are priced per child under 3.
- **Bedrooms.** The first two adults share a room, and any other adult gets a room of their own. Children aged 3–18 share in pairs, and babies sleep with their parents. This gives the suggested flat size: 1+1, 2+1, 3+1 or 4+1.
- **The OECD-modified equivalence scale** is shown alongside, as a cross-check.

## Development

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # unit tests: engine, fetcher parsers (saved pages in scripts/fetch/fixtures), RTL text
npm run build && npx playwright install chromium && npm run test:e2e
npm run fetch:data   # refresh public/data (fx, rent, furniture, market); the market part takes ~90 minutes
```

To refresh only some cities or items, add environment variables:

```bash
MF_CITIES=istanbul,bolu MF_ONLY=bananas,potatoes MF_DEBUG=1 node scripts/fetch/marketfiyati.mjs
EJ_CITIES=trabzon node scripts/fetch/emlakjet.mjs
```

Project layout:

```
config/            cities.json, basket.json (items, quantities, search rules), furniture.json (sellers, link templates)
public/data/       fetched + curated JSON, loaded by the browser at runtime
  food/<city>.json   rent/<city>.json   utilities/<city>.json   furniture.json  fx.json  benchmarks.json  status.json
scripts/fetch/     one fetcher per source; each keeps the last good data on failure
src/engine/        pure calculation code (household, basket, rent, furniture, budget, fx)
src/data/          bundled config, runtime loader, city + national merge
src/state/         state schema v2, validation and v1 migration, share-link and JSON codec
src/pages/         one entry per page (calc, prices, sources, method)
src/ui/            Preact components; src/ui/calc/ holds the calculator steps
src/export/        PDF (jsPDF), Excel (ExcelJS), Arabic shaping for the PDF
tests/e2e/         Playwright end-to-end tests
```

### Adding a city

Add an entry to `config/cities.json`, then run the market and rent fetchers for it (`MF_CITIES=<id>`, `EJ_CITIES=<id>`). The entry needs:
- the city's names in three languages
- one or more market sampling points with a radius
- its Emlakjet slug and plate code
- the number of listing pages to read

Then add `public/data/utilities/<id>.json`, with the same keys as the other cities.

### Updating curated figures

Edit the files in `public/data/utilities/` or `public/data/benchmarks.json`. Each value has `value`, `unit`, `date`, `status`, `source` and `url` fields. Commit the change, and the deploy workflow publishes it.

## Deployment

The site is static and is served by GitHub Pages.

- `.github/workflows/deploy.yml` runs on every push to `main`. It tests, builds and publishes `dist/` to Pages.
- `.github/workflows/update-data.yml` runs every day at 02:00 UTC, and can also be run by hand. It runs the fetchers and commits `public/data/` if anything changed, then calls the deploy workflow.

The site builds with relative paths (`base: './'`), so it also works from any other static host, such as Dokploy, Netlify or a plain web server. Copy the contents of `dist/` after `npm run build`.

## Disclaimer

This is a planning aid, not financial advice. Shelf prices and listings change daily, and listed rents are asking prices. Check the figures that matter to you locally.

## Licence

Code: MIT, see [LICENSE](LICENSE). Fonts in `public/fonts`: Noto (OFL 1.1) and Vazirmatn (OFL 1.1, see `public/fonts/OFL-Vazirmatn.txt`). Data comes from the sources listed above and remains theirs.
