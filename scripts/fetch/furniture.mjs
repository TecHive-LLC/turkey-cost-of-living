// Furniture and appliance prices: IKEA Türkiye category pages (server-rendered product cards)
// and Akakçe category lists (schema.org ItemList JSON-LD). Writes data/prices-furniture.json.
import { http, sleep, quantile, readJson, writeJson, dataPath, configPath, log, nowIso, parseTrNumber } from './lib.mjs';

const SITES = {
  ikea: { base: 'https://www.ikea.com.tr/', name: 'IKEA Türkiye' },
  akakce: { base: 'https://www.akakce.com/', name: 'Akakçe (price comparison)' },
};

/** IKEA category page: each card has <h3><a href=".../urun/...">NAME<span>DESC</span></a></h3> … class="new">13.999 */
export function parseIkea(html) {
  const out = [];
  const chunks = html.split('<h3').slice(1);
  for (const c of chunks) {
    const a = /<a[^>]*href="(https:\/\/www\.ikea\.com\.tr\/urun\/[^"]+)"[^>]*>([^<]*)<span[^>]*>([^<]*)<\/span>/.exec(c);
    if (!a) continue;
    const p = /class="new">\s*([\d.,]+)/.exec(c);
    if (!p) continue;
    const price = parseTrNumber(p[1]);
    if (!(price > 0)) continue;
    out.push({ name: `${a[2].trim()} ${a[3].trim()}`.trim(), url: a[1], price });
  }
  // de-duplicate by URL (cards are repeated in carousels)
  return [...new Map(out.map((x) => [x.url, x])).values()];
}

/** Akakçe category: ItemList of Product with offers.price */
export function parseAkakce(html) {
  const out = [];
  const re = /<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    let d;
    try {
      d = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const graph = d['@graph'] || [d];
    for (const g of graph) {
      if (g['@type'] !== 'ItemList') continue;
      for (const e of g.itemListElement || []) {
        const it = e.item || {};
        const price = Number(it.offers?.price ?? it.offers?.lowPrice);
        if (price > 0) out.push({ name: it.name, url: it.url, price });
      }
    }
  }
  return out;
}

export function filterProducts(products, { include = [], exclude = [] } = {}) {
  const lc = (s) => String(s).toLocaleLowerCase('tr');
  return products.filter((p) => {
    const n = lc(p.name);
    if (include.length && !include.some((w) => n.includes(lc(w)))) return false;
    if (exclude.some((w) => n.includes(lc(w)))) return false;
    return true;
  });
}

export function tiers(products) {
  const prices = products.map((p) => p.price);
  if (prices.length < 3) return null;
  const pick = (target) => products.reduce((a, b) => (Math.abs(b.price - target) < Math.abs(a.price - target) ? b : a));
  const budget = quantile(prices, 0.25);
  const mid = quantile(prices, 0.5);
  const premium = quantile(prices, 0.85);
  return {
    budget, mid, premium, n: prices.length,
    examples: { budget: pick(budget), mid: pick(mid), premium: pick(premium) },
  };
}

export async function run() {
  const { items } = await readJson(configPath('furniture.json'));
  const out = dataPath('prices-furniture.json');
  const prev = (await readJson(out)) || { items: {} };
  const result = { fetched_at: nowIso(), sources: Object.values(SITES).map((s) => ({ name: s.name, url: s.base })), items: {} };
  const cache = new Map();
  let fresh = 0;
  for (const item of items) {
    const { site, path, include, exclude } = item.source;
    const url = SITES[site].base + path;
    let t = null;
    try {
      if (!cache.has(url)) {
        const html = await (await http(url)).text();
        cache.set(url, site === 'ikea' ? parseIkea(html) : parseAkakce(html));
        await sleep(1500);
      }
      const all = cache.get(url);
      t = tiers(filterProducts(all, { include, exclude }));
      // Too few matches for the name filter: fall back to the whole category, flagged.
      if (!t && include?.length) {
        t = tiers(filterProducts(all, { exclude }));
        if (t) t.unfiltered = true;
      }
    } catch (e) {
      log(`furniture ${item.id}: ${e.message}`);
    }
    if (t) {
      result.items[item.id] = { ...t, source: SITES[site].name, url, fetched_at: result.fetched_at };
      fresh++;
      log(`furniture ${item.id}: n=${t.n} budget ${t.budget} / mid ${t.mid} / premium ${t.premium}`);
    } else if (prev.items[item.id]) {
      result.items[item.id] = { ...prev.items[item.id], stale: true };
      log(`furniture ${item.id}: no fresh data, kept previous`);
    } else {
      log(`furniture ${item.id}: no data`);
    }
  }
  if (!fresh) return { ok: false };
  await writeJson(out, result);
  return { ok: true, fresh };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
