# Düzce cost of living

A calculator for what a household would spend each month in Düzce, Türkiye. It uses current supermarket shelf prices, rent listings, furniture prices and local tariffs. The interface is in English, Turkish and Arabic, and Arabic reads right to left.

**Live site:** https://techive-llc.github.io/duzce-cost-of-living/

## What it does

- **Household.** Add each person with their age and sex. Children can also have a school or childcare choice. Ages drive food quantities, bedrooms, beds, school costs and transport passes.
- **Food and groceries.** A basket of 37 staples, priced from BİM, A101, ŞOK, Migros, CarrefourSA, Hakmar and Tarım Kredi stores. Prices come from stores within 12 km of central Düzce, or from İstanbul, Ankara and İzmir for national figures. You can use all stores or a single chain, and type in your own price for any item.
- **Rent.** Taken from current Emlakjet listings for each Düzce district and flat size (1+0 to 4+1). The size is suggested from the household. The deposit, the agent fee (one month's rent plus 20% VAT) and the building fee (aidat) are included. There is a one-year increase projection based on CPI.
- **Bills and transport.** Electricity (two tiers), natural gas, water, internet, phones, public transport and an optional car.
- **School and childcare.** Per child.
- **Setting up a home.** Beds, wardrobes, sofa, white goods and kitchenware, sized to the household. There are three quality tiers taken from Akakçe price lists. The cost can be spread over 12–36 months.
- **Comparison.** Your total next to the TÜRK-İŞ hunger and poverty lines, Numbeo's Türkiye family estimate and the net minimum wage.
- **Currencies.** Totals can be shown in 15 currencies. Rates come from TCMB, with live rates from open.er-api.com.
- **Exports.**
  - A PDF report.
  - An Excel workbook with live formulas: the inputs are the blue cells, and changing them recalculates the totals.
  - A JSON file that you can import again later to continue.
- **Share link.** The whole calculation is compressed into the link (`#s=…`). Anyone who opens it gets the same numbers, can change them and can share a new link. Nothing is stored on a server. Your browser also keeps your last calculation.

Every figure carries a low, typical and high value:
- Low is the cheaper quartile of shelf prices or listings.
- Typical is the median.
- High is the dearer quartile.

## Data sources

| Area | Source | How it's collected |
|---|---|---|
| Food and household goods | [marketfiyati.org.tr](https://marketfiyati.org.tr) (TÜBİTAK's official market-price portal) | Daily, `scripts/fetch/marketfiyati.mjs` |
| Rent | [Emlakjet – kiralık daire, Düzce](https://www.emlakjet.com/kiralik-daire/duzce) | Daily, `scripts/fetch/emlakjet.mjs` |
| Furniture and appliances | [Akakçe](https://www.akakce.com) category price lists | Daily, `scripts/fetch/furniture.mjs` |
| Exchange rates | [TCMB today.xml](https://www.tcmb.gov.tr/kurlar/today.xml), with [open.er-api.com](https://open.er-api.com) for other currencies | Daily, plus a live fetch in the browser |
| Hunger and poverty lines | TÜRK-İŞ, November 2026 ([report](https://www.yatirimx.com.tr/ekonomi/turk-is-kasim-2026-aclik-ve-yoksulluk-siniri-aciklandi)) | Curated, `data/benchmarks.json` |
| Inflation | TÜİK CPI, November 2026 | Curated |
| Minimum wage | [ÇSGB](https://csgb.gov.tr/cgm/haberler/23122025/) | Curated |
| Health share of spending | TÜİK Household Budget Survey 2025 ([summary](https://www.alomaliye.com/2026/06/02/hanehalki-tuketim-harcamasi-2025-en-buyuk-pay-konut-v)) | Curated |
| Utilities, fuel, phones, school, childcare | EPDK/Endeks24, BOTAŞ, Düzce water tariff, Numbeo (Düzce), operator tariffs | Curated, `data/utilities-duzce.json` |
| International comparison | [Numbeo Türkiye](https://www.numbeo.com/cost-of-living/country_result.jsp?country=Turkey), [Numbeo Düzce](https://www.numbeo.com/cost-of-living/in/Duzce-Turkey) | Curated by hand (Numbeo's terms don't allow scraping) |

Each curated value has a `status` field:
- `official`: published by the authority.
- `estimate`: derived from a secondary source.
- `not_found`: a placeholder.

The app shows a tag next to anything that is not official.

### Known gaps

- **Clothing, personal care, leisure, eating out and "other"** have no reliable Düzce or Türkiye source that breaks them out. They start at zero, are flagged in the receipt, and are left out of the total until you enter them.
- **Health** is estimated from food spending, using TÜİK's 2025 spending shares (health 2.2%, food 17.3%).
- **Bread.** Market data covers packaged loaves only. Bakery bread is usually cheaper, so enter your bakery's price per kg.
- **Natural gas** uses the BOTAŞ residential price plus VAT. Local distribution charges are not included, so treat it as a lower bound.
- **Aidat** has no published Düzce figure. Its default is a placeholder.
- **marketfiyati.org.tr** rate-limits bursts of requests. If a daily run fails, the site keeps the last good prices and shows their date.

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
npm test             # unit tests: engine, fetcher parsers, RTL text
npm run build && npx playwright install chromium && npm run test:e2e
npm run fetch:data   # refresh data/*.json (fx, rent, furniture, market)
```

To refresh only some items, add environment variables to the market fetcher. Use `MF_DEBUG=1` to print the matched product titles:

```bash
MF_ONLY=bananas,potatoes MF_DEBUG=1 node scripts/fetch/marketfiyati.mjs
```

Project layout:

```
config/          basket.json (items, quantities, search rules), furniture.json
data/            fetched + curated JSON the app bundles at build time
scripts/fetch/   one fetcher per source; each keeps the last good data on failure
src/engine/      pure calculation code (household, basket, rent, furniture, budget, fx)
src/state/       state schema, validation, share-link and JSON codec
src/ui/          Preact components
src/export/      PDF (jsPDF), Excel (ExcelJS), Arabic shaping for the PDF
tests/e2e/       Playwright end-to-end test
```

### Updating curated figures

Edit `data/benchmarks.json` or `data/utilities-duzce.json`. Each value has `value`, `unit`, `date`, `status`, `source` and `url` fields. Commit the change, and the deploy workflow publishes it.

## Deployment

The site is static and is served by GitHub Pages.

- `.github/workflows/deploy.yml` runs on every push to `main`. It tests, builds and publishes `dist/` to Pages.
- `.github/workflows/update-data.yml` runs every day at 04:30 UTC, and can also be run by hand. It runs the fetchers and commits `data/` if anything changed, then calls the deploy workflow.

The site builds with relative paths (`base: './'`), so it also works from any other static host, such as Dokploy, Netlify or a plain web server. Copy the contents of `dist/` after `npm run build`.

## Disclaimer

This is a planning aid, not financial advice. Shelf prices and listings change daily, and listed rents are asking prices. Check the figures that matter to you locally.

## Licence

Code: MIT, see [LICENSE](LICENSE). Fonts in `public/fonts`: Noto (OFL 1.1) and Vazirmatn (OFL 1.1, see `public/fonts/OFL-Vazirmatn.txt`). Data comes from the sources listed above and remains theirs.
