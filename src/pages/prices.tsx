import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { CITIES, FURNITURE_ITEMS, assemble } from '../data/assemble';
import { loadCity } from '../data/loader';
import { computeBasket, availableChains, sumRanges } from '../engine/basket';
import { defaultState } from '../state/state';
import { fmt } from '../i18n/strings';
import { Select, fmtDate } from '../ui/common';
import { chainName } from '../ui/names';
import { SharedPage, type PageCtx } from './shared-page';
import '../styles.css';

type Row = { id: string; food: number | null; rent: number | null; listings: number; stores: number; date: string };

/** The calculator's default family (2 adults, children of 8 and 4), all stores, typical prices. */
function cityRow(id: string, c: PageCtx, per: Awaited<ReturnType<typeof loadCity>>): Row {
  const data = assemble(id, c.shared, per);
  const s = { ...defaultState(), city: id };
  const lines = computeBasket(s, data).filter((l) => l.qty > 0);
  const own = lines.filter((l) => l.source === 'market').length;
  const rent = per.rent?.province.rooms?.['2+1'];
  return {
    id,
    food: per.food && own >= lines.length * 0.8 ? sumRanges(lines.map((l) => l.cost)).mid : null,
    rent: rent && rent.n >= 5 ? rent.rent.median : null,
    listings: per.rent?.listings ?? 0,
    stores: Object.values(per.food?.stores ?? {}).reduce((a, b) => a + b, 0),
    date: per.food?.fetched_at ?? '',
  };
}

function Compare(c: PageCtx) {
  const { t, lang, money } = c;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pick, setPick] = useState('duzce');
  const [perCity, setPerCity] = useState<Record<string, Awaited<ReturnType<typeof loadCity>>>>({});
  useEffect(() => {
    Promise.all(CITIES.map(async (city) => [city.id, await loadCity(city.id).catch(() => ({ food: null, rent: null, utilities: null }))] as const)).then((all) => {
      setPerCity(Object.fromEntries(all));
      setRows(all.map(([id, per]) => cityRow(id, c, per)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => (b.food ?? 0) + (b.rent ?? 0) - ((a.food ?? 0) + (a.rent ?? 0))), [rows]);
  const max = Math.max(1, ...sorted.map((r) => (r.food ?? 0) + (r.rent ?? 0)));
  const name = (id: string) => CITIES.find((x) => x.id === id)!.names[lang];
  const data = perCity[pick] ? assemble(pick, c.shared, perCity[pick]) : null;

  return (
    <>
      <section class="panel" aria-labelledby="cmp-h">
        <h2 id="cmp-h">{t.pricesTitle}</h2>
        <p class="hint">{t.basketNote}</p>
        {/* Hold the table's place while 20 cities load, so the panels below do not jump. */}
        {!rows && <p role="status" class="table-placeholder">{t.loading}</p>}
        {rows && (
          <div class="table-wrap">
            <table class="data compare-table">
              <thead>
                <tr>
                  <th scope="col">{t.city}</th>
                  <th scope="col" class="n">{t.colBasket}</th>
                  <th scope="col" class="n">{t.colRent}</th>
                  <th scope="col" class="n">{t.colSum}</th>
                  <th scope="col" class="n">{t.colListings}</th>
                  <th scope="col" class="n">{t.colStores}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const sum = (r.food ?? 0) + (r.rent ?? 0);
                  return (
                    <tr key={r.id}>
                      <th scope="row">
                        <a href={`./?city=${r.id}`}>{name(r.id)}</a>
                        <span class="bar-row" aria-hidden="true"><span style={{ inlineSize: `${(sum / max) * 100}%` }} /></span>
                      </th>
                      <td class="n">{r.food == null ? '—' : money(r.food)}</td>
                      <td class="n">{r.rent == null ? '—' : money(r.rent)}</td>
                      <td class="n strong">{r.food == null || r.rent == null ? '—' : money(sum)}</td>
                      <td class="n">{r.listings}</td>
                      <td class="n">{r.stores}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {rows && (
        <div class="controls">
          <Select label={t.city} value={pick} onChange={setPick} options={[...CITIES].sort((a, b) => a.names[lang].localeCompare(b.names[lang], lang)).map((x) => ({ value: x.id, label: x.names[lang] }))} />
        </div>
      )}

      {data && (
        <section class="panel" aria-labelledby="chain-h">
          <h2 id="chain-h">{t.foodByChain}, {name(pick)}</h2>
          <p class="hint">{t.foodByChainLead}</p>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th scope="col">{t.chain}</th><th scope="col" class="n">{t.colBasket}</th><th scope="col" class="n">{t.item}</th></tr></thead>
              <tbody>
                {availableChains(data, 'city')
                  .filter((ch) => ch.items >= data.basket.length * 0.6)
                  .map((ch) => {
                    const s = { ...defaultState(), city: pick };
                    s.food.chain = ch.chain;
                    const lines = computeBasket(s, data).filter((l) => l.qty > 0);
                    return { ch, total: sumRanges(lines.map((l) => l.cost)).mid };
                  })
                  .sort((a, b) => a.total - b.total)
                  .map(({ ch, total }) => (
                    <tr key={ch.chain}>
                      <th scope="row">{chainName(ch.chain)}</th>
                      <td class="n strong">{money(total)}</td>
                      <td class="n">{fmt(t.coverage, { n: ch.items, total: data.basket.length })}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p class="source-line">{data.food.city.source.name} · {fmt(t.updatedOn, { date: fmtDate(data.food.city.fetched_at, lang) })}</p>
        </section>
      )}

      <section class="panel" aria-labelledby="furn-h">
        <h2 id="furn-h">{t.furnBySeller}</h2>
        <p class="hint">{t.furnBySellerLead}</p>
        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr>
                <th scope="col">{t.item}</th>
                {Object.entries(c.shared.furniture.sellers ?? {}).map(([k, s]) => <th scope="col" class="n" key={k}>{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {FURNITURE_ITEMS.map((it) => {
                const p = c.shared.furniture.items[it.id];
                return (
                  <tr key={it.id}>
                    <th scope="row">{it.names[lang]}</th>
                    {Object.keys(c.shared.furniture.sellers ?? {}).map((k) => {
                      const s = p?.sellers?.[k];
                      const ex = s?.examples?.[0];
                      return (
                        <td class="n" key={k}>
                          {s ? (ex ? <a href={s.url} target="_blank" rel="noopener">{money(s.mid)}</a> : money(s.mid)) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p class="source-line">{fmt(t.updatedOn, { date: fmtDate(c.shared.furniture.fetched_at, lang) })}</p>
      </section>
    </>
  );
}

render(<SharedPage page="prices" lead={(t) => t.pricesLead}>{(c) => <Compare {...c} />}</SharedPage>, document.getElementById('app')!);
