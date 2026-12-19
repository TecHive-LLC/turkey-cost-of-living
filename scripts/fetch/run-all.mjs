// Runs every fetcher. A failing source never aborts the others; its previous data stays in place.
// Exit code is 0 as long as the data files are valid, so the scheduled workflow keeps committing what it got.
import { run as market } from './marketfiyati.mjs';
import { run as rent } from './emlakjet.mjs';
import { run as fx } from './tcmb.mjs';
import { run as furniture } from './furniture.mjs';
import { readJson, writeJson, dataPath, log, nowIso } from './lib.mjs';

const jobs = { fx, rent, furniture, market };
const only = process.argv.slice(2);
const status = (await readJson(dataPath('status.json'))) || {};
for (const [name, fn] of Object.entries(jobs)) {
  if (only.length && !only.includes(name)) continue;
  const started = nowIso();
  try {
    const r = await fn();
    status[name] = { ok: !!r.ok, last_attempt: started, ...(r.ok ? { last_success: started } : { last_success: status[name]?.last_success ?? null }) };
    log(`${name}: ${r.ok ? 'ok' : 'no fresh data'}`);
  } catch (e) {
    status[name] = { ok: false, last_attempt: started, last_success: status[name]?.last_success ?? null, error: String(e.message || e) };
    log(`${name}: ERROR ${e.message}`);
  }
}
await writeJson(dataPath('status.json'), status);
