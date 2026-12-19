// Rental listings per city from emlakjet.com (schema.org RealEstateListing JSON-LD in the listing pages).
// Builds per-district, per-room-type rent statistics. Writes public/data/rent/<city>.json.
import { http, sleep, stats, readJson, writeJson, dataPath, configPath, log, nowIso, round2, parseTrNumber } from './lib.mjs';

const BASE = 'https://www.emlakjet.com/kiralik-daire/';
const ONLY = process.env.EJ_CITIES ? process.env.EJ_CITIES.split(',') : null;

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
  // "Düzce, Merkez" or "Bahçecik Mahallesi, Ortahisar": the district is the last part.
  const parts = loc.split(',').map((x) => x.trim()).filter(Boolean);
  const district = parts.length > 1 ? parts[parts.length - 1] : null;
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
export function extractHeadlines(html, cityName = 'Düzce') {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const out = {};
  const re = new RegExp(`${cityName} ([A-ZÇĞİÖŞÜ][a-zçğıöşü]+) Kiralık Daire ₺ ([\\d.,]+)\\/m²`, 'g');
  let m;
  while ((m = re.exec(text))) out[m[1]] = parseTrNumber(m[2]);
  return out;
}

async function runCity(city) {
  const base = BASE + city.emlakjet;
  const cityName = city.names.tr.split(' (')[0];
  const listings = new Map();
  let headlines = {};
  for (let page = 1; page <= city.rentPages; page++) {
    const url = page === 1 ? base : `${base}?sayfa=${page}`;
    let html;
    try {
      html = await (await http(url)).text();
    } catch (e) {
      log(`emlakjet ${city.id} page ${page}: ${e.message}`);
      break;
    }
    if (page === 1) headlines = extractHeadlines(html, cityName);
    const found = extractListings(html);
    const before = listings.size;
    for (const l of found) listings.set(l.url, l);
    if (!found.length || listings.size === before) break;
    await sleep(1200);
  }
  log(`emlakjet ${city.id}: ${listings.size} listings`);
  if (listings.size < 20) {
    log(`emlakjet ${city.id}: too few listings; keeping previous data`);
    return false;
  }
  await writeJson(dataPath(`rent/${city.id}.json`), {
    source: { name: `emlakjet.com – kiralık daire, ${cityName}`, url: base },
    city: city.id,
    fetched_at: nowIso(),
    listings: listings.size,
    headline_m2: headlines,
    ...aggregate([...listings.values()]),
  });
  return true;
}

export async function run() {
  const { cities } = await readJson(configPath('cities.json'));
  let ok = 0;
  for (const city of cities) {
    if (ONLY && !ONLY.includes(city.id)) continue;
    if (await runCity(city)) ok++;
  }
  return { ok: ok > 0, cities: ok };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
