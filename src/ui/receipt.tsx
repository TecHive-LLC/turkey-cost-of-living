import { useRef, useState } from 'preact/hooks';
import type { AppData } from '../engine/data-types';
import { fmt } from '../i18n/strings';
import { MAX_LINK, defaultState, fromExportText, shareUrl, toExportFile } from '../state/state';
import { fmtDate, useApp } from './common';
import { cityName } from './names';

export const dataDates = (d: AppData): Record<string, string> => ({
  food: d.food.city.fetched_at,
  rent: d.rent.fetched_at,
  furniture: d.furniture.fetched_at,
  fx: d.fx.fetched_at,
});

export function Receipt() {
  const { t, money, budget, state, lang, data } = useApp();
  const b = budget;
  const shown = b.categories.filter((c) => c.range.mid > 0.5);
  const max = Math.max(1, ...shown.map((c) => c.range.mid));
  const bm = data.benchmarks.items;
  const food = b.categories.find((c) => c.key === 'food')!.range.mid;
  const n = state.members.length;
  return (
    <aside class="receipt" id="receipt" aria-labelledby="receipt-h" tabIndex={-1}>
      <div class="receipt-paper">
        <p class="receipt-head" id="receipt-h">{t.receiptTitle}</p>
        <p class="receipt-place">{state.title || t.untitled}<br />{cityName(data.city, lang)}, {fmt(t.persons, { n })}</p>
        <p class="total" aria-live="polite">{money(b.monthly.mid)}</p>
        <dl class="range3">
          <div><dt>{t.low}</dt><dd>{money(b.monthly.low)}</dd></div>
          <div><dt>{t.typical}</dt><dd>{money(b.monthly.mid)}</dd></div>
          <div><dt>{t.high}</dt><dd>{money(b.monthly.high)}</dd></div>
        </dl>
        <ul class="lines">
          {shown.map((c) => (
            <li key={c.key}>
              <span class="line-label">{t.cat[c.key]}</span>
              <span class="leader" aria-hidden="true" />
              <span class="line-amt">{money(c.range.mid)}</span>
              <span class="bar" style={{ inlineSize: `${(c.range.mid / max) * 100}%` }} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <dl class="sub">
          <div><dt>{t.perYear}</dt><dd>{money(b.yearly.mid)}</dd></div>
          <div><dt>{t.perPerson}</dt><dd>{money(b.perPerson.mid)}</dd></div>
        </dl>
        {b.missing.length > 0 && <p class="missing">{fmt(t.missingNote, { list: b.missing.map((k) => t.cat[k]).join(lang === 'ar' ? '، ' : ', ') })}</p>}
        <div class="cut" aria-hidden="true" />
        <p class="receipt-head small">{t.upfront}</p>
        <ul class="lines">
          {b.upfront.deposit > 0 && <li><span class="line-label">{t.upDeposit}</span><span class="leader" /><span class="line-amt">{money(b.upfront.deposit)}</span></li>}
          {b.upfront.agentFee > 0 && <li><span class="line-label">{t.upAgent}</span><span class="leader" /><span class="line-amt">{money(b.upfront.agentFee)}</span></li>}
          {b.upfront.furniture > 0 && <li><span class="line-label">{t.upFurniture}</span><span class="leader" /><span class="line-amt">{money(b.upfront.furniture)}</span></li>}
          <li class="line-total"><span class="line-label">{t.upTotal}</span><span class="leader" /><span class="line-amt">{money(b.upfront.total)}</span></li>
        </ul>
        <div class="cut" aria-hidden="true" />
        <p class="receipt-head small">{t.compare}</p>
        <ul class="compare">
          <li><span>{t.hungerLine}</span><strong>{money(bm.turkis_hunger_line.value ?? 0)}</strong><span class="hint">{t.yourFood}: {money(food)} · {bm.turkis_hunger_line.date}</span></li>
          <li><span>{t.povertyLine}</span><strong>{money(bm.turkis_poverty_line.value ?? 0)}</strong><span class="hint">{t.yourTotal}: {money(b.monthly.mid)}</span></li>
          <li><span>{t.numbeoFamily}</span><strong>{money(bm.numbeo_turkey_family4_excl_rent.value ?? 0)}</strong><span class="hint">{bm.numbeo_turkey_family4_excl_rent.date}</span></li>
          <li><span>{t.minWage}</span><strong>{money(bm.min_wage_net.value ?? 0)}</strong><span class="hint">{bm.min_wage_net.date}</span></li>
        </ul>
        <p class="receipt-foot">{fmt(t.updatedOn, { date: fmtDate(data.food.city.fetched_at, lang) })}</p>
      </div>
      <Actions />
    </aside>
  );
}

function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const fileBase = (title: string) =>
  `turkey-cost-of-living-${(title || 'calculation').toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40)}-${new Date().toISOString().slice(0, 10)}`;

function Actions() {
  const app = useApp();
  const { t, state, update, data } = app;
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const copyLink = async () => {
    const url = shareUrl(state, location.href);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard blocked: put the link in the address bar to copy by hand. It is removed on the next reload.
      history.replaceState(null, '', url);
    }
    setMsg(url.length > MAX_LINK ? { kind: 'warn', text: fmt(t.linkLong, { n: url.length }) } : { kind: 'ok', text: t.linkCopied });
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      console.error(e);
      setMsg({ kind: 'warn', text: String((e as Error).message || e) });
    } finally {
      setBusy(null);
    }
  };

  const pdf = () => run('pdf', async () => {
    const { buildPdf } = await import('../export/pdf');
    download(`${fileBase(state.title)}.pdf`, await buildPdf(app));
  });
  const xlsx = () => run('xlsx', async () => {
    const { buildXlsx } = await import('../export/xlsx');
    download(`${fileBase(state.title)}.xlsx`, await buildXlsx(app));
  });
  const json = () => download(`${fileBase(state.title)}.json`, new Blob([JSON.stringify(toExportFile(state, dataDates(data)), null, 2)], { type: 'application/json' }));

  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const next = fromExportText(await file.text());
      update((s) => Object.assign(s, next));
      setMsg({ kind: 'ok', text: fmt(t.imported, { file: file.name }) });
    } catch {
      setMsg({ kind: 'warn', text: t.importFailed });
    }
  };

  return (
    <div class="actions">
      <p class="receipt-head small">{t.actions}</p>
      <label class="title-field">
        <span class="sr-only">{t.untitled}</span>
        <input type="text" value={state.title} placeholder={t.titlePlaceholder} onInput={(e) => update((s) => { s.title = (e.target as HTMLInputElement).value.slice(0, 120); })} />
      </label>
      <button class="btn btn-primary" type="button" onClick={copyLink}>{t.copyLink}</button>
      <div class="btn-row">
        <button class="btn" type="button" onClick={pdf} disabled={!!busy}>{busy === 'pdf' ? t.working : t.downloadPdf}</button>
        <button class="btn" type="button" onClick={xlsx} disabled={!!busy}>{busy === 'xlsx' ? t.working : t.downloadXlsx}</button>
      </div>
      <div class="btn-row">
        <button class="btn" type="button" onClick={json}>{t.downloadJson}</button>
        <button class="btn" type="button" onClick={() => fileRef.current?.click()}>{t.importJson}</button>
        <input ref={fileRef} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-label={t.importJson} onChange={onFile} data-testid="import-input" />
      </div>
      {msg && <p class={`msg msg-${msg.kind}`} role="status">{msg.text}</p>}
      <label class="notes">
        <span class="num-label">{t.notes}</span>
        <textarea rows={3} value={state.notes} placeholder={t.notesPlaceholder} onInput={(e) => update((s) => { s.notes = (e.target as HTMLTextAreaElement).value.slice(0, 4000); })} />
      </label>
      <p class="hint">{t.autosaved}</p>
      <button class="btn-quiet" type="button" onClick={() => { if (confirm(t.resetConfirm)) update((s) => Object.assign(s, defaultState(s.lang, s.city), { currency: s.currency })); }}>{t.reset}</button>
    </div>
  );
}

/** Phones: the total stays in view at the bottom; the button jumps to the full summary. */
export function MobileTotal() {
  const { t, money, budget } = useApp();
  return (
    <div class="mobile-total">
      <p>
        <strong aria-live="polite">{money(budget.monthly.mid)}</strong> <span>{t.perMonthShort}</span>
      </p>
      <a class="btn btn-primary" href="#receipt">{t.seeBreakdown}</a>
    </div>
  );
}
