import { useMemo } from 'preact/hooks';
import { availableChains, sumRanges } from '../../engine/basket';
import { fmt } from '../../i18n/strings';
import { Num, Select, Step, Tag, fmtDate, useApp } from '../common';
import { chainName, cityName } from '../names';

export function Food() {
  const { state, update, t, lang, money, budget, data } = useApp();
  const region = state.food.region;
  const file = data.food[region];
  const chains = useMemo(() => availableChains(data, region), [data, region]);
  const stores = Object.values(file.stores ?? {}).reduce((a, b) => a + b, 0);
  const byId = Object.fromEntries(data.basket.map((b) => [b.id, b]));
  const groups = [...new Set(budget.basket.map((l) => l.group))];
  const counted = budget.basket.filter((l) => l.qty > 0);
  const total = sumRanges(counted.map((l) => l.cost));
  const city = cityName(data.city, lang);
  const overrides = Object.keys(state.food.overrides).length;
  return (
    <Step n={2} id="food" title={t.stepFood} lead={fmt(t.foodLead, { n: data.basket.length, stores })}>
      <div class="controls">
        <Select label={t.region} value={region} onChange={(v) => update((s) => { s.food.region = v; })} options={[{ value: 'city', label: fmt(t.regionCity, { city }) }, { value: 'national', label: t.regionNational }]} />
        <Select
          label={t.chain}
          value={chains.some((c) => c.chain === state.food.chain) ? state.food.chain : 'all'}
          onChange={(v) => update((s) => { s.food.chain = v; })}
          options={[{ value: 'all', label: t.chainAll }, ...chains.map((c) => ({ value: c.chain, label: `${chainName(c.chain)} (${c.items}/${data.basket.length})` }))]}
        />
      </div>
      <p class="step-sum">
        <strong>{money(total.mid)}</strong> {t.perMonthShort}
        <span class="hint"> {fmt(t.coverage, { n: counted.filter((l) => l.source !== 'missing').length, total: counted.length })}</span>
      </p>
      <details class="items" open={overrides > 0}>
        <summary>{t.showItems}</summary>
        <div class="table-wrap">
          <table class="data">
            <thead>
              <tr>
                <th scope="col">{t.item}</th>
                <th scope="col" class="n">{t.perMonth}</th>
                <th scope="col" class="n">{t.unitPrice}</th>
                <th scope="col" class="n">{t.cost}</th>
                <th scope="col" class="n">{t.editPrice}</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g}>
                <tr class="group-row">
                  <th colSpan={5} scope="colgroup">{t.groups[g as keyof typeof t.groups] ?? g}</th>
                </tr>
                {budget.basket.filter((l) => l.group === g).map((l) => {
                  const item = byId[l.id];
                  const chainStats = file.items[l.id]?.chains;
                  const ex = chainStats && l.chainUsed && Object.hasOwn(chainStats, l.chainUsed) ? chainStats[l.chainUsed] : undefined;
                  const unit = t.units[l.unit as keyof typeof t.units];
                  return (
                    <tr key={l.id} class={l.qty === 0 ? 'muted' : ''}>
                      <th scope="row">
                        {item.names[lang]}
                        {l.source === 'missing' && <Tag kind="warn">{t.noPrice}</Tag>}
                        {l.source === 'other-region' && <Tag kind="info">{t.otherRegion}</Tag>}
                        {l.stale && <Tag kind="warn">{t.stale}</Tag>}
                        {ex?.example && <span class="hint">{fmt(t.priceFrom, { title: ex.example.title, store: ex.example.store })}</span>}
                        {item.note && l.source !== 'override' && <span class="hint note">{item.note[lang]}</span>}
                      </th>
                      <td class="n">{l.qty.toFixed(l.unit === 'pcs' ? 0 : 1)} {unit}</td>
                      <td class="n">{l.source === 'missing' ? '—' : `${money(l.unitPrice.mid)}/${unit}`}</td>
                      <td class="n strong">{l.qty ? money(l.cost.mid) : '—'}</td>
                      <td class="n">
                        <Num hideLabel label={`${t.editPrice}: ${item.names[lang]} (TRY/${unit})`} value={state.food.overrides[l.id] ?? null} placeholder="TRY" onChange={(v) => update((s) => { if (v == null) delete s.food.overrides[l.id]; else s.food.overrides[l.id] = v; })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      </details>
      <p class="source-line">
        {file.source.name} · {file.label} · {fmt(t.updatedOn, { date: fmtDate(file.fetched_at, lang) })}
      </p>
    </Step>
  );
}
