// Düzce rental listings from emlakjet.com (schema.org RealEstateListing JSON-LD in the listing pages).
// Builds per-district, per-room-type rent statistics. Writes data/rent-duzce.json.
import { http, sleep, stats, readJson, writeJson, dataPath, log, nowIso, round2, parseTrNumber } from './lib.mjs';

const BASE = 'https://www.emlakjet.com/kiralik-daire/duzce';
const MAX_PAGES = 15;

/** Extract all RealEstateListing objects from the ld+json blocks of a page. */
export function extractListings(html) {
  const out = [];
  const re = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    let json;
    try {
      json = JSON.parse(m[1]);
    } catch {
      continue;
    }
    walk(json, (node) => {
      if (node && node['@type'] === 'RealEstateListing') out.push(node);
    });
  }
  return out.map(normalise).filter(Boolean);
}

function walk(node, fn) {
  if (Array.isArray(node)) node.forEach((n) => walk(n, fn));
  else if (node && typeof node === 'object') {
    fn(node);
    Object.values(node).forEach((v) => walk(v, fn));
  }
}

function prop(node, name) {
  const list = node.additionalProperty || node.about?.additionalProperty || [];
  const p = list.find((x) => x.name === name);
  return p ? p.value : undefined;
}

export function normalise(node) {
  const price = Number(node.offers?.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (node.offers?.priceCurrency && node.offers.priceCurrency !== 'TRY') return null;
  const loc = String(prop(node, 'Konum') || '');
  const district = loc.split(',')[1]?.trim() || null;
  const rooms = String(prop(node, 'Oda Sayısı') || '').trim() || null;
  const m2 = parseTrNumber(String(prop(node, 'Metrekare') || '').replace(/[^\d.,]/g, '')) || null;
  return { url: node.url, price, district, rooms, m2, date: node.datePosted || null };
}

/** Group "4+1", "5+1", "4+2"… into "4+1+" so groups have enough listings. */
export function roomBucket(rooms) {
  const m = /^(\d+)\+(\d+)/.exec(rooms || '');
  if (!m) return rooms === 'Stüdyo' || rooms === '1+0' ? '1+0' : null;
  const n = Number(m[1]);
  if (n >= 4) return '4+1+';
  return `${n}+1`;
}

export function aggregate(listings) {
  const usable = listings.filter((l) => l.price >= 2000 && l.price <= 500000); // drop typos / daily rentals
  const group = (list) => {
    const rooms = {};
    for (const l of list) {
      const b = roomBucket(l.rooms);
      if (b) (rooms[b] ||= []).push(l);
    }
    const perM2 = list.filter((l) => l.m2 >= 20 && l.m2 <= 400).map((l) => round2(l.price / l.m2));
    return {
      n: list.length,
      rent: stats(list.map((l) => l.price)),
      perM2: stats(perM2),
      rooms: Object.fromEntries(
        Object.entries(rooms).map(([k, v]) => [k, { n: v.length, rent: stats(v.map((l) => l.price)), m2: stats(v.map((l) => l.m2).filter(Boolean)) }]),
      ),
    };
  };
  const byDistrict = {};
  for (const l of usable) if (l.district) (byDistrict[l.district] ||= []).push(l);
  return {
    province: group(usable),
    districts: Object.fromEntries(Object.entries(byDistrict).map(([d, list]) => [d, group(list)])),
  };
}

/** Emlakjet's own headline "ortalama m² fiyatları" per district on the first page. */
export function extractHeadlines(html) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const out = {};
  const re = /Düzce ([A-ZÇĞİÖŞÜ][a-zçğıöşü]+) Kiralık Daire ₺ ([\d.,]+)\/m²/g;
  let m;
  while ((m = re.exec(text))) out[m[1]] = parseTrNumber(m[2]);
  return out;
}

export async function run() {
  const out = dataPath('rent-duzce.json');
  const listings = new Map();
  let headlines = {};
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = page === 1 ? BASE : `${BASE}?sayfa=${page}`;
    let html;
    try {
      html = await (await http(url)).text();
    } catch (e) {
      log(`emlakjet page ${page}: ${e.message}`);
      break;
    }
    if (page === 1) headlines = extractHeadlines(html);
    const found = extractListings(html);
    const before = listings.size;
    for (const l of found) listings.set(l.url, l);
    log(`emlakjet page ${page}: ${found.length} listings (${listings.size} unique)`);
    if (!found.length || listings.size === before) break;
    await sleep(1200);
  }
  if (listings.size < 20) {
    log('emlakjet: too few listings; keeping previous data');
    return { ok: false };
  }
  const agg = aggregate([...listings.values()]);
  await writeJson(out, {
    source: { name: 'emlakjet.com – kiralık daire, Düzce', url: BASE },
    fetched_at: nowIso(),
    listings: listings.size,
    headline_m2: headlines,
    ...agg,
  });
  return { ok: true, n: listings.size };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
