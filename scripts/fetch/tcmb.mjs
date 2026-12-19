// Official exchange rates from the Central Bank of the Republic of Türkiye (TCMB today.xml),
// topped up with open.er-api.com for currencies TCMB does not list (e.g. EGP, AED).
// Writes data/fx.json as "TRY per 1 unit of currency". The app also fetches live rates in the browser.
import { http, readJson, writeJson, dataPath, log, nowIso } from './lib.mjs';

export function parseTcmb(xml) {
  const date = /Date="([^"]+)"/.exec(xml)?.[1] || null;
  const rates = {};
  const re = /<Currency[^>]*CurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g;
  let m;
  while ((m = re.exec(xml))) {
    const body = m[2];
    const unit = Number(/<Unit>([\d.]+)<\/Unit>/.exec(body)?.[1] || 1);
    const sell = Number(/<ForexSelling>([\d.]+)<\/ForexSelling>/.exec(body)?.[1]);
    const buy = Number(/<ForexBuying>([\d.]+)<\/ForexBuying>/.exec(body)?.[1]);
    const v = Number.isFinite(sell) && sell > 0 ? sell : buy;
    if (Number.isFinite(v) && v > 0) rates[m[1]] = v / unit;
  }
  return { date, rates };
}

export async function run() {
  const out = dataPath('fx.json');
  const prev = await readJson(out);
  const result = { base: 'TRY', meaning: 'TRY per 1 unit', fetched_at: nowIso(), sources: [], rates: { TRY: 1 } };
  try {
    const xml = await (await http('https://www.tcmb.gov.tr/kurlar/today.xml')).text();
    const t = parseTcmb(xml);
    Object.assign(result.rates, t.rates);
    result.sources.push({ name: 'TCMB indicative rates (forex selling)', url: 'https://www.tcmb.gov.tr/kurlar/today.xml', date: t.date });
    log(`tcmb: ${Object.keys(t.rates).length} rates (${t.date})`);
  } catch (e) {
    log(`tcmb failed: ${e.message}`);
  }
  try {
    const j = await (await http('https://open.er-api.com/v6/latest/TRY')).json();
    let added = 0;
    for (const [code, perTry] of Object.entries(j.rates || {})) {
      if (!result.rates[code] && perTry > 0) {
        result.rates[code] = 1 / perTry;
        added++;
      }
    }
    result.sources.push({ name: 'ExchangeRate-API (open.er-api.com), for currencies TCMB does not list', url: 'https://www.exchangerate-api.com', date: j.time_last_update_utc });
    log(`open.er-api: +${added} rates`);
  } catch (e) {
    log(`open.er-api failed: ${e.message}`);
  }
  if (Object.keys(result.rates).length < 5) {
    log('fx: no fresh rates; keeping previous file');
    return { ok: false, prev: !!prev };
  }
  await writeJson(out, result);
  return { ok: true };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => process.exit(r.ok ? 0 : 1));
}
