import { useMemo, useState } from 'preact/hooks';
import { availableChains, sumRanges } from '../../engine/basket';
import { fmt } from '../../i18n/strings';
import { Step, Tag, fmtDate, useApp } from '../common';
import { MoneyField, Segmented, SelectField, Stepper } from '../fields';
import { MapPin, Store } from '../icons';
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
  const edited = Object.keys(state.food.overrides).length + Object.keys(state.food.qty).length;
  // Open at first when there are edits; afterwards it stays as the user leaves it (never snaps shut mid-typing).
  const [openAtStart] = useState(edited > 0);
  return (
    <Step id="food" title={t.stepFood} lead={fmt(t.foodLead, { n: data.basket.length, stores })}>
      <div class="field-grid">
        <Segmented
          label={t.region}
          value={region}
          onChange={(v) => update((s) => { s.food.region = v; })}
          options={[{ value: 'city', label: city, icon: MapPin }, { value: 'national', label: t.regionNational, icon: Store }]}
        />
        <SelectField
          label={t.chain}
          value={chains.some((c) => c.chain === state.food.chain) ? state.food.chain : 'all'}
          onChange={(v) => update((s) => { s.food.chain = v; })}
          options={[{ value: 'all', label: t.chainAll }, ...chains.map((c) => ({ value: c.chain, label: `${chainName(c.chain)} (${c.items}/${data.basket.length})` }))]}
        />
      </div>
      <p class="step-sum">
        <strong>{money(total.mid)}</strong> {t.perMonthShort}
        <span class="hint"> ({fmt(t.coverage, { n: counted.filter((l) => l.source !== 'missing').length, total: counted.length })})</span>
      </p>
      <details class="items" open={openAtStart}>
        <summary>{t.showItems}<span class="summary-hint">{t.itemsEditHint}</span></summary>
        <div class="item-table food-table" role="table" aria-label={t.stepFood}>
          <div class="it-row it-head" role="row">
            <span role="columnheader">{t.item}</span>
            <span role="columnheader">{t.perMonth}</span>
            <span role="columnheader">{t.unitPrice}</span>
            <span role="columnheader" class="n">{t.cost}</span>
          </div>
          {groups.map((g) => (
            <div role="rowgroup" key={g} class="it-group">
              <div class="it-group-h" role="row"><span role="rowheader">{t.groups[g as keyof typeof t.groups] ?? g}</span></div>
              {budget.basket.filter((l) => l.group === g).map((l) => {
                const item = byId[l.id];
                const name = item.names[lang];
                const chainStats = file.items[l.id]?.chains;
                const ex = chainStats && l.chainUsed && Object.hasOwn(chainStats, l.chainUsed) ? chainStats[l.chainUsed] : undefined;
                const unit = t.units[l.unit as keyof typeof t.units];
                const pcs = l.unit === 'pcs';
                return (
                  <div key={l.id} class={`it-row ${l.qty === 0 ? 'muted' : ''}`} role="row">
                    <div class="it-name" role="rowheader">
                      <span class="it-title">{name}</span>
                      {l.source === 'missing' && <Tag kind="warn">{t.noPrice}</Tag>}
                      {l.source === 'other-region' && <Tag kind="info">{t.otherRegion}</Tag>}
                      {l.stale && <Tag kind="warn">{t.stale}</Tag>}
                      {ex?.example && <span class="hint">{fmt(t.priceFrom, { title: ex.example.title, store: ex.example.store })}</span>}
                      {item.note && l.source !== 'override' && <span class="hint note">{item.note[lang]}</span>}
                    </div>
                    <div class="it-qty" role="cell">
                      <Stepper
                        hideLabel
                        label={`${t.perMonth}: ${name} (${unit})`}
                        value={Math.round(l.qty * (pcs ? 1 : 10)) / (pcs ? 1 : 10)}
                        decimals={pcs ? 0 : 1}
                        step={pcs ? 1 : 0.5}
                        max={1000}
                        unit={unit}
                        onChange={(v) => update((s) => { s.food.qty[l.id] = v; })}
                        onReset={l.qtySource === 'override' ? () => update((s) => { delete s.food.qty[l.id]; }) : undefined}
                      />
                      {l.qtySource === 'override' && <span class="hint">{fmt(t.qtyAuto, { v: `${l.autoQty.toFixed(pcs ? 0 : 1)} ${unit}` })}</span>}
                    </div>
                    <div class="it-price" role="cell">
                      <MoneyField
                        hideLabel
                        className="compact"
                        label={`${t.editPrice}: ${name} (TRY/${unit})`}
                        value={state.food.overrides[l.id] ?? null}
                        fallback={l.source === 'missing' || l.source === 'override' ? null : Math.round(l.unitPrice.mid * 100) / 100}
                        unit={`/${unit}`}
                        onChange={(v) => update((s) => { if (v == null) delete s.food.overrides[l.id]; else s.food.overrides[l.id] = v; })}
                      />
                    </div>
                    <div class="it-cost n" role="cell">{l.qty ? money(l.cost.mid) : '—'}</div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </details>
      <p class="source-line">
        {file.source.name}, {file.label}, {fmt(t.updatedOn, { date: fmtDate(file.fetched_at, lang) })}
      </p>
    </Step>
  );
}
