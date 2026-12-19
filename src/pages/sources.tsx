import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { CITIES, mergeUtilities } from '../data/assemble';
import { loadCity, loadStatus } from '../data/loader';
import type { UtilitiesData } from '../engine/data-types';
import { fmt } from '../i18n/strings';
import { Tag, fmtDate } from '../ui/common';
import { SharedPage, type PageCtx } from './shared-page';
import '../styles.css';

const CITY_KEYS = ['water_price', 'transit_pass', 'internet_home', 'kres_private', 'private_school_year', 'aidat'];

function Sources(c: PageCtx) {
  const { t, lang, shared } = c;
  const [status, setStatus] = useState<Awaited<ReturnType<typeof loadStatus>>>(null);
  const [city, setCity] = useState<Record<string, UtilitiesData | null>>({});
  useEffect(() => {
    loadStatus().then(setStatus, () => setStatus(null));
    Promise.all(CITIES.map(async (x) => [x.id, (await loadCity(x.id).catch(() => null))?.utilities ?? null] as const)).then((all) => setCity(Object.fromEntries(all)));
  }, []);
  const num = (v: number) => v.toLocaleString(lang === 'tr' ? 'tr-TR' : lang === 'ar' ? 'ar' : 'en-GB');
  const st = (s: string, fallback?: boolean) =>
    fallback ? <Tag kind="warn">{t.statusEstimate}</Tag> : s === 'official' ? <Tag kind="ok">{t.statusOfficial}</Tag> : s === 'not_found' ? <Tag kind="warn">{t.statusNotFound}</Tag> : <Tag kind="info">{t.statusEstimate}</Tag>;
  const live = [
    { key: 'market', name: shared.nationalFood.source.name, url: shared.nationalFood.source.url, what: t.stepFood },
    { key: 'rent', name: 'Emlakjet', url: 'https://www.emlakjet.com/', what: t.stepHousing },
    ...Object.values(shared.furniture.sellers ?? {}).map((s) => ({ key: 'furniture', name: s.name, url: s.url, what: t.stepFurniture })),
    ...shared.fx.sources.map((s) => ({ key: 'fx', name: s.name, url: s.url, what: t.currency })),
  ];
  const national = [...Object.entries(shared.nationalUtilities.items), ...Object.entries(shared.benchmarks.items)].filter(([k]) => !k.endsWith('_fallback'));
  return (
    <>
      <section class="panel" aria-labelledby="live-h">
        <h2 id="live-h">{t.sourceStatus}</h2>
        <ul class="sources">
          {live.map((s) => {
            const x = status?.[s.key];
            return (
              <li key={s.name}>
                <a href={s.url} target="_blank" rel="noopener">{s.name}</a> <span class="hint">{s.what}</span>
                {x && (
                  <span class={`hint ${x.ok ? '' : 'warn'}`}>
                    {' '}
                    {x.ok ? fmt(t.statusOk, { date: fmtDate(x.last_success, lang) }) : fmt(t.statusFailed, { date: fmtDate(x.last_success, lang) })}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section class="panel" aria-labelledby="nat-h">
        <h2 id="nat-h">{t.localSources}</h2>
        <ul class="sources">
          {national.map(([k, v]) => (
            <li key={k}>
              {st(v.status)} {v.url ? <a href={v.url} target="_blank" rel="noopener">{v.source}</a> : v.source}
              <span class="hint"> {k.replace(/_/g, ' ')} = {typeof v.value === 'number' ? num(v.value) : '—'} {v.unit} ({v.date ?? '—'})</span>
            </li>
          ))}
          {shared.benchmarks.shares && (
            <li>
              <Tag kind="ok">{t.statusOfficial}</Tag> <a href={shared.benchmarks.shares.url} target="_blank" rel="noopener">{shared.benchmarks.shares.source}</a>
              <span class="hint"> {Object.entries(shared.benchmarks.shares.groups).map(([g, v]) => `${g} ${v}%`).join(', ')}</span>
            </li>
          )}
        </ul>
      </section>

      <section class="panel" aria-labelledby="city-h">
        <h2 id="city-h">{t.cityValues}</h2>
        {CITIES.map((x) => {
          const u = city[x.id];
          if (u === undefined) return null;
          const m = mergeUtilities(shared.nationalUtilities, u);
          return (
            <details key={x.id} class="city-sources">
              <summary>{x.names[lang]}</summary>
              <div class="table-wrap">
                <table class="data">
                  <thead><tr><th scope="col">{t.colItem}</th><th scope="col" class="n">{t.colValue}</th><th scope="col">{t.source}</th></tr></thead>
                  <tbody>
                    {CITY_KEYS.map((k) => {
                      const v = m.items[k];
                      return (
                        <tr key={k}>
                          <th scope="row">{t.utilNames[k]}</th>
                          <td class="n">{v?.value == null ? '—' : `${num(v.value)} TRY`}</td>
                          <td>
                            {v ? st(v.status, v.fallback) : st('not_found')}{' '}
                            {v?.fallback ? fmt(t.fallbackNote, { city: x.names[lang] }) : v?.url ? <a href={v.url} target="_blank" rel="noopener">{v.source}</a> : v?.source ?? ''}
                            {v?.date && <span class="hint"> ({v.date})</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}

render(<SharedPage page="sources" lead={(t) => t.sourcesLead}>{(c) => <Sources {...c} />}</SharedPage>, document.getElementById('app')!);
