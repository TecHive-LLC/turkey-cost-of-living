// Furniture and appliance prices from several sellers, pooled into budget / mid / premium tiers.
//   Akakçe       – price-comparison category lists (schema.org ItemList JSON-LD), many shops at once
//   IKEA Türkiye – reference product pages (Product JSON-LD); IKEA's category lists are script-rendered
//   İstikbal, Doğtaş – server-rendered category product cards
//   Bellona      – category pages with Product JSON-LD
// Writes public/data/furniture.json. Per seller it keeps tiers and example products with links,
// so the app can show where each price came from.
import { http, sleep, quantile, readJson, writeJson, dataPath, configPath, log, nowIso, parseTrNumber } from './lib.mjs';

export const SELLERS = {
  akakce: { name: 'Akakçe', base: 'https://www.akakce.com/' },
  ikea: { name: 'IKEA Türkiye', base: 'https://www.ikea.com.tr/' },
  istikbal: { name: 'İstikbal', base: 'https://www.istikbal.com.tr/' },
  dogtas: { name: 'Doğtaş', base: 'https://www.dogtas.com/' },
  bellona: { name: 'Bellona', base: 'https://www.bellona.com.tr/' },
};

/** Absolute https URL, or null: a scraped href is untrusted and must never become javascript: or data: in the app. */
export function abs(base, url) {
  try {
    const u = new URL(url || base, base);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function ldBlocks(html) {
  const out = [];
  const re = /<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      out.push(JSON.parse(m[1]));
    } catch {
      /* broken block: skip */
    }
  }
  return out;
}

function walk(node, fn) {
  if (Array.isArray(node)) node.forEach((n) => walk(n, fn));
  else if (node && typeof node === 'object') {
    fn(node);
    Object.values(node).forEach((v) => walk(v, fn));
  }
}

const dedupe = (list) => [...new Map(list.map((x) => [x.url, x])).values()];

/** Akakçe category: ItemList of Product with offers.price */
export function parseAkakce(html) {
  const out = [];
  for (const d of ldBlocks(html)) {
    for (const g of d['@graph'] || [d]) {
      if (g['@type'] !== 'ItemList') continue;
      for (const e of g.itemListElement || []) {
        const it = e.item || {};
        const price = Number(it.offers?.price ?? it.offers?.lowPrice);
        if (price > 0) out.push({ name: it.name, url: abs(SELLERS.akakce.base, it.url), price });
      }
    }
  }
  return out;
}

/** Any page with schema.org Product nodes (Bellona category pages, IKEA product pages). */
export function parseLdProducts(html, base, pageUrl) {
  const out = [];
  for (const d of ldBlocks(html)) {
    walk(d, (n) => {
      if (n['@type'] !== 'Product') return;
      const offer = Array.isArray(n.offers) ? n.offers[0] : n.offers;
      const price = Number(offer?.price ?? offer?.lowPrice);
      if (!(price > 0) || (offer?.priceCurrency && offer.priceCurrency !== 'TRY')) return;
      out.push({ name: String(n.name || '').trim(), url: abs(base, n.url || pageUrl), price: Math.round(price * 100) / 100 });
    });
  }
  return dedupe(out);
}

/** İstikbal: <div class="showcase-title"><a href="/urun/..." title="NAME"> … <div class="showcase-price-new"> 16.990,00 TL */
export function parseIstikbal(html) {
  const out = [];
  const re = /class="showcase-title">\s*<a href="([^"]+)" title="([^"]+)"[\s\S]*?class="showcase-price-new">\s*([\d.,]+)\s*TL/g;
  let m;
  while ((m = re.exec(html))) {
    const price = parseTrNumber(m[3]);
    if (price > 0) out.push({ name: decode(m[2]), url: abs(SELLERS.istikbal.base, m[1]), price });
  }
  return dedupe(out);
}

/** Doğtaş: <a href="https://www.dogtas.com/p-19641" class="c-p-i-link" title="NAME"> … <div class="new-sale-price"> 13.325,78 TL */
export function parseDogtas(html) {
  const out = [];
  // One chunk per card, so a card without a price can never take the next card's price.
  const parts = html.split(/(?=<a href="[^"]+"\s+class="c-p-i-link")/).slice(1);
  for (const part of parts) {
    const head = /^<a href="([^"]+)"\s+class="c-p-i-link"\s+title="([^"]+)"/.exec(part);
    const price = /class="new-sale-price">\s*([\d.,]+)\s*TL/.exec(part);
    if (!head || !price) continue;
    const p = parseTrNumber(price[1]);
    if (p > 0) out.push({ name: decode(head[2]), url: abs(SELLERS.dogtas.base, head[1]), price: p });
  }
  return dedupe(out);
}

/** Each seller adds at most this many products to the pooled tiers, spread evenly over its price range. */
const PER_SELLER = 12;
export function capSample(products, n) {
  if (products.length <= n) return products;
  const sorted = [...products].sort((a, b) => a.price - b.price);
  return Array.from({ length: n }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (n - 1))]);
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&#039;/g, "'").replace(/&quot;/g, '"').trim();

export function filterProducts(products, { include = [], exclude = [] } = {}) {
  products = products.filter((p) => p.url);
  const lc = (s) => String(s).toLocaleLowerCase('tr');
  return products.filter((p) => {
    const n = lc(p.name);
    if (include.length && !include.some((w) => n.includes(lc(w)))) return false;
    if (exclude.some((w) => n.includes(lc(w)))) return false;
    return true;
  });
}

/**
 * budget = 25th percentile, mid = median, premium = 85th percentile.
 * With fewer than 3 products (e.g. IKEA reference items) it falls back to min / median / max.
 */
export function tiers(products) {
  const prices = products.map((p) => p.price);
  if (!prices.length) return null;
  const few = prices.length < 3;
  const budget = few ? Math.min(...prices) : quantile(prices, 0.25);
  const mid = quantile(prices, 0.5);
  const premium = few ? Math.max(...prices) : quantile(prices, 0.85);
  const pick = (target) => products.reduce((a, b) => (Math.abs(b.price - target) < Math.abs(a.price - target) ? b : a));
  return {
    budget, mid, premium, n: prices.length,
    examples: [...new Map([pick(budget), pick(mid), pick(premium)].map((p) => [p.url, p])).values()],
  };
}

const PARSERS = { akakce: parseAkakce, istikbal: parseIstikbal, dogtas: parseDogtas, bellona: (h) => parseLdProducts(h, SELLERS.bellona.base) };

/** Products one seller offers for an item (filtered), using a per-run page cache. */
async function sellerProducts(seller, cfg, cache) {
  if (seller === 'ikea') {
    const all = [];
    for (const url of cfg) {
      if (!cache.has(url)) {
        cache.set(url, parseLdProducts(await (await http(url)).text(), SELLERS.ikea.base, url).slice(0, 1));
        await sleep(1200);
      }
      all.push(...cache.get(url).filter((p) => p.url));
    }
    return { url: cfg[0], products: all };
  }
  const url = cfg.url ?? abs(SELLERS[seller].base, cfg.path);
  if (!cache.has(url)) {
    cache.set(url, PARSERS[seller](await (await http(url)).text()));
    await sleep(1500);
  }
  let products = filterProducts(cache.get(url), cfg);
  let unfiltered = false;
  // Akakçe only: too few matches for the size filter → whole category, flagged.
  if (seller === 'akakce' && products.length < 3 && cfg.include?.length) {
    products = filterProducts(cache.get(url), { exclude: cfg.exclude });
    unfiltered = true;
  }
  return { url, products, unfiltered };
}

export async function run() {
  const { items } = await readJson(configPath('furniture.json'));
  const out = dataPath('furniture.json');
  const prev = (await readJson(out)) || { items: {} };
  const result = {
    fetched_at: nowIso(),
    sellers: Object.fromEntries(Object.entries(SELLERS).map(([k, s]) => [k, { name: s.name, url: s.base }])),
    items: {},
  };
  const cache = new Map();
  let fresh = 0;
  for (const item of items) {
    const sellers = {};
    const pooled = [];
    for (const [seller, cfg] of Object.entries(item.sources || {})) {
      if (!cfg || !SELLERS[seller]) continue;
      try {
        const { url, products, unfiltered } = await sellerProducts(seller, cfg, cache);
        const t = tiers(products);
        if (t) {
          sellers[seller] = { ...t, url, ...(unfiltered ? { unfiltered: true } : {}) };
          pooled.push(...capSample(products, PER_SELLER));
        }
      } catch (e) {
        log(`furniture ${item.id}/${seller}: ${e.message}`);
        const old = prev.items?.[item.id]?.sellers?.[seller];
        if (old) sellers[seller] = { ...old, stale: true };
      }
    }
    // Pooled across sellers; capSample keeps a long list (Akakçe) from drowning a short one (IKEA's 3 products).
    const t = tiers(pooled);
    if (t && Object.values(sellers).some((s) => !s.stale)) {
      result.items[item.id] = { budget: t.budget, mid: t.mid, premium: t.premium, n: t.n, sellers, fetched_at: result.fetched_at };
      fresh++;
      log(`furniture ${item.id}: ${Object.entries(sellers).map(([k, s]) => `${k} ${s.n}`).join(', ')} → ${t.budget} / ${t.mid} / ${t.premium}`);
    } else if (prev.items?.[item.id]) {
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
