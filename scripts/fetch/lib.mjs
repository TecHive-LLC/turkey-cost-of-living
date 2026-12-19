// Shared helpers for the data fetchers. Pure Node 20+, no dependencies.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const dataPath = (name) => path.join(ROOT, 'public', 'data', name);
export const configPath = (name) => path.join(ROOT, 'config', name);

export const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch with timeout + retries (exponential backoff). Throws after the last attempt. */
export async function http(url, { method = 'GET', headers = {}, body, timeout = 20000, retries = 2, backoff = 1000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'user-agent': UA, 'accept-language': 'tr-TR,tr;q=0.9,en;q=0.8', ...headers },
        body,
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return res;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep(backoff * 2 ** attempt);
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr;
}

export async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export async function writeJson(file, obj) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

/** Quantile on a sorted copy (linear interpolation). */
export function quantile(values, q) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return round2(v[lo] + (v[hi] - v[lo]) * (pos - lo));
}

export const round2 = (x) => Math.round(x * 100) / 100;

export function stats(values) {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return null;
  return {
    min: round2(Math.min(...v)),
    p25: quantile(v, 0.25),
    median: quantile(v, 0.5),
    p75: quantile(v, 0.75),
    max: round2(Math.max(...v)),
    n: v.length,
  };
}

/** Turkish number "1.234,56" -> 1234.56 ; also accepts "1234.56". */
export function parseTrNumber(s) {
  if (s == null) return NaN;
  const str = String(s).trim();
  if (/,\d{1,2}$/.test(str) || (str.includes(',') && str.includes('.'))) {
    return Number(str.replace(/\./g, '').replace(',', '.'));
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(str)) return Number(str.replace(/\./g, ''));
  return Number(str.replace(',', '.'));
}

/**
 * Parse marketfiyati unitPrice strings like "99,50 ₺/Lt", "4,30 ₺/Adet", "120,00 ₺/Kg", "12,5 ₺/100 Gr".
 * Returns { value, unit } normalised to kg | l | pcs, or null.
 */
export function parseUnitPrice(s) {
  if (!s) return null;
  const m = String(s).match(/([\d.,]+)\s*₺\s*\/\s*(\d+(?:[.,]\d+)?)?\s*([A-Za-zçğıöşüÇĞİÖŞÜ]+)/);
  if (!m) return null;
  let value = parseTrNumber(m[1]);
  const per = m[2] ? parseTrNumber(m[2]) : 1;
  const u = m[3].toLocaleLowerCase('tr');
  let unit;
  if (['kg', 'kilo', 'kilogram'].includes(u)) unit = 'kg';
  else if (['gr', 'g', 'gram'].includes(u)) { unit = 'kg'; value = (value / per) * 1000; return { value: round2(value), unit }; }
  else if (['lt', 'l', 'litre', 'lıtre'].includes(u)) unit = 'l';
  else if (['ml', 'mililitre'].includes(u)) { unit = 'l'; value = (value / per) * 1000; return { value: round2(value), unit }; }
  else if (['adet', 'ad', 'rulo', 'paket', 'pk'].includes(u)) unit = 'pcs';
  else return null;
  return { value: round2(value / per), unit };
}

/** Split a title into lowercase (tr locale) word tokens. */
export function tokens(title) {
  return String(title).toLocaleLowerCase('tr').split(/[^a-zçğıöşüâîû0-9]+/u).filter(Boolean);
}

/**
 * Match a product against include/exclude/categories rules.
 * include: a word ("muz") must appear as a whole token; "muz*" matches a token prefix; a phrase with a space is a substring.
 * exclude: substrings (any hit rejects). categories: at least one substring must appear in the joined category list.
 * excludeCategories: any substring hit in the category list rejects (e.g. frozen food).
 */
export function titleMatches(title, { include = [], exclude = [], categories = null, excludeCategories = [] } = {}, productCategories = []) {
  const lower = ` ${String(title).toLocaleLowerCase('tr')} `;
  const toks = tokens(title);
  const hit = (w) => {
    const x = w.toLocaleLowerCase('tr');
    if (x.includes(' ')) return lower.includes(x);
    if (x.endsWith('*')) return toks.some((t) => t.startsWith(x.slice(0, -1)));
    return toks.includes(x);
  };
  if (include.length && !include.some(hit)) return false;
  if (exclude.some((w) => lower.includes(w.toLocaleLowerCase('tr')))) return false;
  const cats = productCategories.join(' | ').toLocaleLowerCase('tr');
  if (categories && categories.length && !categories.some((c) => cats.includes(c.toLocaleLowerCase('tr')))) return false;
  if (excludeCategories.some((c) => cats.includes(c.toLocaleLowerCase('tr')))) return false;
  return true;
}

export const nowIso = () => new Date().toISOString();

export function log(...args) {
  console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...args);
}
