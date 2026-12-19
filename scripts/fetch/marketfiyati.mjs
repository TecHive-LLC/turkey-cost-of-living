// Grocery prices from marketfiyati.org.tr (TÜBİTAK price-comparison portal).
// Covers BİM, A101, ŞOK, Migros, CarrefourSA, Hakmar, Tarım Kredi… by store location.
// Writes data/prices-food.json. If a region/item fails, the previous value is kept and marked stale.
import { http, sleep, stats, parseUnitPrice, titleMatches, readJson, writeJson, dataPath, configPath, log, nowIso, round2 } from './lib.mjs';

const API = 'https://api.marketfiyati.org.tr/api/v2';
export const REGIONS = {
  duzce: { label: 'Düzce (merkez, 12 km)', points: [{ lat: 40.8438, lon: 31.1565, km: 12 }] },
  national: {
    label: 'Türkiye sample (İstanbul, Ankara, İzmir)',
    points: [
      { lat: 41.0082, lon: 28.9784, km: 4 },
      { lat: 39.9334, lon: 32.8597, km: 4 },
      { lat: 38.4237, lon: 27.1428, km: 4 },
    ],
  },
};
const PAGES = Number(process.env.MF_PAGES || 2); // API returns 25 products per page
const DELAY = Number(process.env.MF_DELAY || 1100); // be polite: the API blocks bursts
const ONLY = process.env.MF_ONLY ? process.env.MF_ONLY.split(',') : null;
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

export async function run() {
  const { items } = await readJson(configPath('basket.json'));
  const out = dataPath('prices-food.json');
  const prev = (await readJson(out)) || { items: {}, regions: {} };
  const result = {
    source: { name: 'marketfiyati.org.tr (TÜBİTAK)', url: 'https://marketfiyati.org.tr/' },
    fetched_at: nowIso(),
    regions: {},
    items: {},
  };
  let fresh = 0;
  for (const [key, region] of Object.entries(REGIONS)) {
    let depots;
    try {
      depots = await depotsFor(region);
      const count = {};
      for (const d of depots.values()) count[d.chain] = (count[d.chain] || 0) + 1;
      result.regions[key] = { label: region.label, stores: count, fetched_at: nowIso() };
      log(`marketfiyati ${key}: ${depots.size} stores`, count);
    } catch (e) {
      log(`marketfiyati ${key}: nearest failed (${e.message}); keeping previous data`);
      result.regions[key] = { ...(prev.regions?.[key] || { label: region.label }), stale: true };
      continue;
    }
    for (const item of items) {
      if (ONLY && !ONLY.includes(item.id)) {
        if (prev.items?.[item.id]) result.items[item.id] = prev.items[item.id];
        continue;
      }
      let summary = null;
      try {
        const offers = await itemOffers(item, region, depots);
        if (offers.length) summary = summarise(offers);
        log(`  ${key}/${item.id}: ${offers.length} offers, median ${summary?.all?.median ?? '-'} TL/${item.unit}`);
      } catch (e) {
        log(`  ${key}/${item.id}: failed (${e.message})`);
      }
      result.items[item.id] ||= { unit: item.unit };
      if (summary?.all) {
        result.items[item.id][key] = { ...summary, fetched_at: result.fetched_at };
        fresh++;
      } else if (prev.items?.[item.id]?.[key]) {
        result.items[item.id][key] = { ...prev.items[item.id][key], stale: true };
      }
      await sleep(DELAY);
    }
  }
  if (!fresh) {
    log('marketfiyati: nothing fresh; leaving file untouched');
    return { ok: false };
  }
  await writeJson(out, result);
  return { ok: true, fresh };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
