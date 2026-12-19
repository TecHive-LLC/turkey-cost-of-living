import { useState } from 'preact/hooks';
import type { FurnitureItem } from '../../engine/data-types';
import { fmt } from '../../i18n/strings';
import { chosenCost } from '../../engine/furniture';
import { SELLER_LINKS, USED_LINKS } from '../../data/assemble';
import { Step, Tag, fmtDate, useApp } from '../common';
import { MoneyField, Segmented, SelectField, Slider, Stepper, Switch } from '../fields';
import { ExternalLink, Ico, Search, Store } from '../icons';
import { cityName, fillLink } from '../names';

/** Products behind an item's price, plus search links to check new and second-hand prices. */
export function CheckPrices({ item }: { item: FurnitureItem }) {
  const { t, lang, money, data } = useApp();
  const p = data.furniture.items[item.id];
  const sellers = data.furniture.sellers ?? {};
  const city = data.city;
  return (
    <details class="check">
      <summary><Ico as={Search} size={14} />{t.checkPrices}<span class="sr-only">: {item.names[lang]}</span></summary>
      <div class="check-body">
        {p && Object.keys(p.sellers ?? {}).length > 0 && (
          <>
            <p class="check-h">{fmt(t.examplesTitle, { date: fmtDate(p.fetched_at, lang) })}</p>
            <ul class="examples">
              {Object.entries(p.sellers).flatMap(([sid, s]) =>
                s.examples.slice(0, 2).map((ex) => (
                  <li key={ex.url}>
                    <a href={ex.url} target="_blank" rel="noopener">{ex.name}<Ico as={ExternalLink} size={12} /></a>
                    <span class="ex-meta">{sellers[sid]?.name ?? sid}, {money(ex.price)}</span>
                  </li>
                )),
              )}
            </ul>
          </>
        )}
        <p class="check-h">{t.searchNew}</p>
        <ul class="links">
          {Object.entries(SELLER_LINKS).map(([k, l]) => (
            <li key={k}><a href={fillLink(l.url, item.query)} target="_blank" rel="noopener"><Ico as={Store} size={13} />{l.name}</a></li>
          ))}
        </ul>
        {item.used !== false && (
          <>
            <p class="check-h">{fmt(t.searchUsed, { city: cityName(city, lang) })}</p>
            <ul class="links">
              {Object.entries(USED_LINKS).map(([k, l]) => (
                <li key={k}><a href={fillLink(l.url, item.query, city)} target="_blank" rel="noopener"><Ico as={Search} size={13} />{l.name}</a></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}

export function Furniture() {
  const { state, update, t, lang, money, budget, data } = useApp();
  const f = state.furniture;
  const [showAll, setShowAll] = useState(false);
  const byId = Object.fromEntries(data.furnitureItems.map((i) => [i.id, i]));
  const groups = [...new Set(budget.furniture.lines.map((l) => l.group))];
  const sellerIds = Object.keys(data.furniture.sellers ?? {});
  // A row the user set (even to 0) stays in view, so lowering a quantity never makes the row vanish.
  const counted = budget.furniture.lines.filter((l) => l.qty > 0 || l.qtySource === 'override');
  const shown = showAll ? budget.furniture.lines : counted;
  const hidden = budget.furniture.lines.length - counted.length;
  const edited = Object.keys(f.overrides).length + Object.keys(f.qty).length;
  // Open at first when there are edits; afterwards it stays as the user leaves it (never snaps shut mid-typing).
  const [openAtStart] = useState(edited > 0);
  return (
    <Step id="furniture" title={t.stepFurniture} lead={fmt(t.furnitureLead, { rooms: budget.rent.rooms })}>
      <Switch label={t.furnitureOn} checked={f.enabled} onChange={(v) => update((s) => { s.furniture.enabled = v; })} />
      {f.enabled && (
        <>
          <Segmented
            label={t.tier}
            value={f.tier}
            className="tier-seg"
            onChange={(v) => update((s) => { s.furniture.tier = v; })}
            options={[{ value: 'budget', label: t.tierBudget }, { value: 'mid', label: t.tierMid }, { value: 'premium', label: t.tierPremium }, { value: 'used', label: t.tierUsed }]}
          />
          <div class="field-grid">
            {f.tier === 'used' && <Slider label={t.usedPct} value={f.usedPct} min={10} max={90} step={5} format={(v) => `${v}%`} onChange={(v) => update((s) => { s.furniture.usedPct = v; })} />}
            <SelectField label={t.seller} value={f.seller} onChange={(v) => update((s) => { s.furniture.seller = v; })} options={[{ value: 'all', label: t.sellerAll }, ...sellerIds.map((id) => ({ value: id, label: data.furniture.sellers[id].name }))]} />
            <Slider label={t.spread} value={f.spreadMonths} min={0} max={48} step={6} format={(v) => (v ? fmt(t.months, { n: v }) : t.spreadNone)} onChange={(v) => update((s) => { s.furniture.spreadMonths = v; })} />
          </div>
          {f.tier === 'used' && <p class="note-line"><Tag kind="info">{t.statusEstimate}</Tag> {t.usedNote}</p>}
          <p class="step-sum">
            <strong>{money(budget.furniture.chosen)}</strong>
            {f.spreadMonths > 0 && <span> = {money(budget.furniture.chosen / f.spreadMonths)} {t.perMonthShort} × {f.spreadMonths}</span>}
            <span class="hint"> ({fmt(t.coverage, { n: counted.filter((l) => l.included && l.source !== 'missing').length, total: counted.length })})</span>
          </p>
          <details class="items" open={openAtStart}>
            <summary>{t.showItems}<span class="summary-hint">{t.itemsEditHint}</span></summary>
            {hidden > 0 && <Switch className="show-all" label={fmt(t.showAllItems, { n: hidden })} checked={showAll} onChange={setShowAll} />}
            <div class="item-table furn-table" role="table" aria-label={t.stepFurniture}>
              <div class="it-row it-head" role="row">
                <span role="columnheader">{t.item}</span>
                <span role="columnheader">{t.qty}</span>
                <span role="columnheader">{t.unitPrice}</span>
                <span role="columnheader" class="n">{t.cost}</span>
              </div>
              {groups.map((g) => {
                const rows = shown.filter((l) => l.group === g);
                if (!rows.length) return null;
                return (
                  <div role="rowgroup" key={g} class="it-group">
                    <div class="it-group-h" role="row"><span role="rowheader">{t.fgroups[g as keyof typeof t.fgroups] ?? g}</span></div>
                    {rows.map((l) => {
                      const it = byId[l.id];
                      const name = it.names[lang];
                      const unit = chosenCost({ cost: l.unitPrice, source: l.source }, f.tier, f.usedPct);
                      return (
                        <div key={l.id} class={`it-row ${l.included && l.qty > 0 ? '' : 'muted'}`} role="row">
                          <div class="it-name" role="rowheader">
                            {it.optional ? (
                              <Switch label={<>{name} <span class="hint-inline">({t.optional})</span></>} checked={l.included} onChange={(v) => update((s) => { s.furniture.optional[l.id] = v; })} />
                            ) : (
                              <span class="it-title">{name}</span>
                            )}
                            {l.source === 'missing' && <Tag kind="warn">{t.noPrice}</Tag>}
                            {l.stale && <Tag kind="warn">{t.stale}</Tag>}
                            <CheckPrices item={it} />
                          </div>
                          <div class="it-qty" role="cell">
                            <Stepper
                              hideLabel
                              label={`${t.qty}: ${name}`}
                              value={l.qty}
                              max={50}
                              onChange={(v) => update((s) => { s.furniture.qty[l.id] = v; })}
                              onReset={l.qtySource === 'override' ? () => update((s) => { delete s.furniture.qty[l.id]; }) : undefined}
                            />
                            {l.qtySource === 'override' && <span class="hint">{fmt(t.qtyAuto, { v: l.autoQty })}</span>}
                          </div>
                          <div class="it-price" role="cell">
                            <MoneyField
                              hideLabel
                              className="compact"
                              label={`${t.editPrice}: ${name}`}
                              value={f.overrides[l.id] ?? null}
                              fallback={l.source === 'missing' || l.source === 'override' ? null : Math.round(unit)}
                              onChange={(v) => update((s) => { if (v == null) delete s.furniture.overrides[l.id]; else s.furniture.overrides[l.id] = v; })}
                            />
                          </div>
                          <div class="it-cost n" role="cell">{l.included && l.qty ? money(chosenCost(l, f.tier, f.usedPct)) : '—'}</div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </details>
          <p class="source-line">{Object.values(data.furniture.sellers ?? {}).map((s) => s.name).join(', ')}, {fmt(t.updatedOn, { date: fmtDate(data.furniture.fetched_at, lang) })}</p>
        </>
      )}
    </Step>
  );
}
