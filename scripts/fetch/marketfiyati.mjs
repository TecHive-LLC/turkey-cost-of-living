// Grocery prices from marketfiyati.org.tr (TÜBİTAK price-comparison portal).
// Covers BİM, A101, ŞOK, Migros, CarrefourSA, Hakmar, Tarım Kredi… by store location.
// Writes public/data/food/<city>.json and food/national.json. If a city/item fails, the previous value is kept and marked stale.
import { http, sleep, stats, parseUnitPrice, titleMatches, readJson, writeJson, dataPath, configPath, log, nowIso, round2 } from './lib.mjs';

const API = 'https://api.marketfiyati.org.tr/api/v2';
const PAGES_OVERRIDE = process.env.MF_PAGES ? Number(process.env.MF_PAGES) : null; // API returns 25 products per page
const DELAY = Number(process.env.MF_DELAY || 1100); // be polite: the API blocks bursts
const ONLY = process.env.MF_ONLY ? process.env.MF_ONLY.split(',') : null;
const CITIES = process.env.MF_CITIES ? process.env.MF_CITIES.split(',') : null;
const DEBUG = !!process.env.MF_DEBUG;

async function post(endpoint, payload) {
  const res = await http(`${API}/${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cache-control': 'no-cache', origin: 'https://marketfiyati.org.tr', referer: 'https://marketfiyati.org.tr/' },
    body: JSON.stringify(payload),
    retries: 4,
    backoff: 3000, // the API drops connections in bursts; wait it out
  });
  return res.json();
}

/** Quantity parsed from refinedVolumeOrWeight / title, e.g. "400 GR", "5 Lt", "24 Adet". */
export function parseQuantity(text) {
  const m = String(text || '').toLocaleLowerCase('tr').match(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|lt|l|ml|adet|'l[iıuü])\b/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const u = m[2];
  if (u === 'kg') return { unit: 'kg', qty: n };
  if (u === 'gr' || u === 'g') return { unit: 'kg', qty: n / 1000 };
  if (u === 'lt' || u === 'l') return { unit: 'l', qty: n };
  if (u === 'ml') return { unit: 'l', qty: n / 1000 };
  return { unit: 'pcs', qty: n };
}

/** Convert one product×store offer into a unit price in the item's unit, or null. */
export function offerUnitPrice(item, product, depotInfo) {
  const parsed = parseUnitPrice(depotInfo.unitPrice);
  if (parsed && parsed.unit === item.unit && parsed.value > 0) return parsed.value;
  // Loose bread sold "1 Adet": convert with a standard loaf weight.
  if (item.search.pcsWeightKg && item.unit === 'kg') {
    const t = product.title.toLocaleLowerCase('tr').trim();
    if ((item.search.pcsTitles || []).includes(t)) return round2(depotInfo.price / item.search.pcsWeightKg);
  }
  const q = parseQuantity(product.refinedVolumeOrWeight) || parseQuantity(product.refinedQuantityUnit) || parseQuantity(product.title);
  if (q && q.unit === item.unit && q.qty > 0) return round2(depotInfo.price / q.qty);
  return null;
}

async function depotsFor(region) {
  const ids = new Map();
  for (const [i, p] of region.points.entries()) {
    const list = await post('nearest', { latitude: p.lat, longitude: p.lon, distance: p.km });
    for (const d of list) ids.set(d.id, { chain: d.marketName, name: d.sellerName, point: i });
    await sleep(DELAY);
  }
  return ids;
}

async function itemOffers(item, region, depots) {
  // Some searches bury the fresh product under processed ones ("domates" → paste first), so an item may ask for more pages.
  const PAGES = PAGES_OVERRIDE ?? Math.max(region.marketPages ?? 1, item.search.pages ?? 1);
  const offers = [];
  for (const [i, point] of region.points.entries()) {
  const depotIds = [...depots].filter(([, d]) => d.point === i).map(([id]) => id);
  if (!depotIds.length) continue;
  for (let page = 0; page < PAGES; page++) {
    const r = await post('search', {
      keywords: item.search.keywords,
      latitude: point.lat,
      longitude: point.lon,
      distance: point.km,
      depots: depotIds,
      pages: page,
      size: 25,
    });
    for (const product of r.content || []) {
      if (!titleMatches(product.title, item.search, product.categories || [])) continue;
      if (DEBUG) console.log('     +', product.title, '|', (product.categories || []).slice(0, 2).join(' / '));
      for (const d of product.productDepotInfoList || []) {
        if (!depots.has(d.depotId)) continue;
        const up = offerUnitPrice(item, product, d);
        if (up == null) continue;
        offers.push({ chain: d.marketAdi, price: up, title: product.title, store: d.depotName, packPrice: d.price });
      }
    }
    if (!r.content || r.content.length < 25) break;
    await sleep(DELAY);
  }
  }
  return offers;
}

/** Drop absurd outliers (wrong product matches): keep within [median/3, median*3]. */
export function trimOutliers(offers) {
  if (offers.length < 4) return offers;
  const s = stats(offers.map((o) => o.price));
  return offers.filter((o) => o.price >= s.median / 3 && o.price <= s.median * 3);
}

export function summarise(offers) {
  const clean = trimOutliers(offers);
  const chains = {};
  for (const o of clean) (chains[o.chain] ||= []).push(o);
  const byChain = {};
  for (const [chain, list] of Object.entries(chains)) {
    const cheapest = list.reduce((a, b) => (a.price <= b.price ? a : b));
    byChain[chain] = { ...stats(list.map((o) => o.price)), example: { title: cheapest.title, store: cheapest.store, packPrice: cheapest.packPrice } };
  }
  return { all: stats(clean.map((o) => o.price)), chains: byChain };
}

/** One city: writes public/data/food/<id>.json, keeping the previous value of any item that fails. */
async function runCity(city, items) {
  const out = dataPath(`food/${city.id}.json`);
  const prev = (await readJson(out)) || { items: {} };
  const result = {
    source: { name: 'marketfiyati.org.tr (TÜBİTAK)', url: 'https://marketfiyati.org.tr/' },
    city: city.id,
    label: `${city.names.tr} (${city.points.length} × ${city.points[0].km} km)`,
    fetched_at: nowIso(),
    stores: {},
    items: {},
  };
  let depots;
  try {
    depots = await depotsFor(city);
    for (const d of depots.values()) result.stores[d.chain] = (result.stores[d.chain] || 0) + 1;
    log(`marketfiyati ${city.id}: ${depots.size} stores`, result.stores);
  } catch (e) {
    log(`marketfiyati ${city.id}: nearest failed (${e.message}); keeping previous data`);
    return { fresh: 0 };
  }
  let fresh = 0;
  for (const item of items) {
    if (ONLY && !ONLY.includes(item.id)) {
      if (prev.items?.[item.id]) result.items[item.id] = prev.items[item.id];
      continue;
    }
    let summary = null;
    try {
      const offers = await itemOffers(item, city, depots);
      if (offers.length) summary = summarise(offers);
      log(`  ${city.id}/${item.id}: ${offers.length} offers, median ${summary?.all?.median ?? '-'} TL/${item.unit}`);
    } catch (e) {
      log(`  ${city.id}/${item.id}: failed (${e.message})`);
    }
    if (summary?.all) {
      result.items[item.id] = { unit: item.unit, ...summary, fetched_at: result.fetched_at };
      fresh++;
    } else if (prev.items?.[item.id]) {
      result.items[item.id] = { ...prev.items[item.id], stale: true };
    }
    await sleep(DELAY);
  }
  if (fresh) await writeJson(out, result);
  return { fresh };
}

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : round2((v[m - 1] + v[m]) / 2);
};
/** Combines per-city stats: median of each quantile across cities, true min/max, summed n. */
export function combineStats(list) {
  const ok = list.filter(Boolean);
  if (!ok.length) return null;
  return {
    min: Math.min(...ok.map((s) => s.min)),
    p25: median(ok.map((s) => s.p25)),
    median: median(ok.map((s) => s.median)),
    p75: median(ok.map((s) => s.p75)),
    max: Math.max(...ok.map((s) => s.max)),
    n: ok.reduce((a, s) => a + s.n, 0),
    cities: ok.length,
  };
}

/** Türkiye-wide figures built from the city files (no extra requests). */
const STALE_MAX_MS = 14 * 24 * 3600 * 1000;

export async function buildNational(cities, items) {
  const files = (await Promise.all(cities.map((c) => readJson(dataPath(`food/${c.id}.json`))))).filter(Boolean);
  const result = { source: { name: 'marketfiyati.org.tr (TÜBİTAK)', url: 'https://marketfiyati.org.tr/' }, city: 'national', label: `Türkiye (${files.length} cities)`, fetched_at: nowIso(), items: {} };
  for (const item of items) {
    // A city's kept (stale) price counts for two weeks at most; after that it would pass old prices off as today's.
    const per = files.map((f) => f.items?.[item.id]).filter((p) => p && (!p.stale || Date.now() - Date.parse(p.fetched_at ?? 0) < STALE_MAX_MS));
    const all = combineStats(per.map((p) => p.all));
    if (!all) continue;
    const chainIds = [...new Set(per.flatMap((p) => Object.keys(p.chains || {})))];
    const chains = {};
    for (const c of chainIds) {
      const list = per.map((p) => p.chains?.[c]).filter(Boolean);
      chains[c] = { ...combineStats(list), example: list[0].example };
    }
    const stale = per.some((p) => p.stale);
    result.items[item.id] = { unit: item.unit, all, chains, fetched_at: result.fetched_at, ...(stale ? { stale: true } : {}) };
  }
  await writeJson(dataPath('food/national.json'), result);
  return files.length;
}

export async function run() {
  const { items } = await readJson(configPath('basket.json'));
  const { cities } = await readJson(configPath('cities.json'));
  let fresh = 0;
  const perCity = {};
  for (const city of cities) {
    if (CITIES && !CITIES.includes(city.id)) continue;
    const r = await runCity(city, items);
    perCity[city.id] = r.fresh;
    fresh += r.fresh;
  }
  const n = await buildNational(cities, items);
  log(`marketfiyati: ${fresh} fresh item prices; national from ${n} cities`);
  return { ok: fresh > 0, fresh, perCity };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
