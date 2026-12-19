import type { FurnitureItem } from '../../engine/data-types';
import { fmt } from '../../i18n/strings';
import { chosenCost } from '../../engine/furniture';
import { SELLER_LINKS, USED_LINKS } from '../../data/assemble';
import { Num, Select, Step, Tag, Toggle, fmtDate, useApp } from '../common';
import { cityName, fillLink } from '../names';

/** Products behind an item's price, plus search links to check new and second-hand prices. */
export function CheckPrices({ item }: { item: FurnitureItem }) {
  const { t, lang, money, data } = useApp();
  const p = data.furniture.items[item.id];
  const sellers = data.furniture.sellers ?? {};
  const city = data.city;
  return (
    <details class="check">
      <summary>{t.checkPrices}<span class="sr-only">: {item.names[lang]}</span></summary>
      <div class="check-body">
        {p && Object.keys(p.sellers ?? {}).length > 0 && (
          <>
            <p class="check-h">{fmt(t.examplesTitle, { date: fmtDate(p.fetched_at, lang) })}</p>
            <ul class="examples">
              {Object.entries(p.sellers).flatMap(([sid, s]) =>
                s.examples.slice(0, 2).map((ex) => (
                  <li key={ex.url}>
                    <a href={ex.url} target="_blank" rel="noopener">{ex.name}</a>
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
            <li key={k}><a href={fillLink(l.url, item.query)} target="_blank" rel="noopener">{l.name}</a></li>
          ))}
        </ul>
        {item.used !== false && (
          <>
            <p class="check-h">{fmt(t.searchUsed, { city: cityName(city, lang) })}</p>
            <ul class="links">
              {Object.entries(USED_LINKS).map(([k, l]) => (
                <li key={k}><a href={fillLink(l.url, item.query, city)} target="_blank" rel="noopener">{l.name}</a></li>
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
  const byId = Object.fromEntries(data.furnitureItems.map((i) => [i.id, i]));
  const groups = [...new Set(budget.furniture.lines.map((l) => l.group))];
  const sellerIds = Object.keys(data.furniture.sellers ?? {});
  const shown = budget.furniture.lines.filter((l) => l.qty > 0);
  const overrides = Object.keys(f.overrides).length;
  return (
    <Step n={7} id="furniture" title={t.stepFurniture} lead={fmt(t.furnitureLead, { rooms: budget.rent.rooms })}>
      <Toggle label={t.furnitureOn} checked={f.enabled} onChange={(v) => update((s) => { s.furniture.enabled = v; })} />
      {f.enabled && (
        <>
          <div class="controls">
            <Select label={t.tier} value={f.tier} onChange={(v) => update((s) => { s.furniture.tier = v; })} options={[{ value: 'budget', label: t.tierBudget }, { value: 'mid', label: t.tierMid }, { value: 'premium', label: t.tierPremium }, { value: 'used', label: t.tierUsed }]} />
            {f.tier === 'used' && <Num label={t.usedPct} value={f.usedPct} min={10} max={90} suffix="%" onChange={(v) => update((s) => { s.furniture.usedPct = v ?? 50; })} />}
            <Select label={t.seller} value={f.seller} onChange={(v) => update((s) => { s.furniture.seller = v; })} options={[{ value: 'all', label: t.sellerAll }, ...sellerIds.map((id) => ({ value: id, label: data.furniture.sellers[id].name }))]} />
            <Select label={t.spread} value={String(f.spreadMonths)} onChange={(v) => update((s) => { s.furniture.spreadMonths = Number(v); })} options={[{ value: '0', label: t.spreadNone }, ...[6, 12, 24, 36, 48].map((n) => ({ value: String(n), label: fmt(t.months, { n }) }))]} />
          </div>
          {f.tier === 'used' && <p class="hint"><Tag kind="info">{t.statusEstimate}</Tag> {t.usedNote}</p>}
          <p class="step-sum">
            <strong>{money(budget.furniture.chosen)}</strong>
            <span class="hint"> {fmt(t.coverage, { n: shown.filter((l) => l.included && l.source !== 'missing').length, total: shown.length })}</span>
          </p>
          <details class="items" open={overrides > 0}>
            <summary>{t.showItems}</summary>
            <div class="table-wrap">
              <table class="data">
                <thead>
                  <tr>
                    <th scope="col">{t.item}</th>
                    <th scope="col" class="n">{t.qty}</th>
                    <th scope="col" class="n">{t.unitPrice}</th>
                    <th scope="col" class="n">{t.cost}</th>
                    <th scope="col" class="n">{t.editPrice}</th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g}>
                    <tr class="group-row"><th colSpan={5} scope="colgroup">{t.fgroups[g as keyof typeof t.fgroups] ?? g}</th></tr>
                    {shown.filter((l) => l.group === g).map((l) => {
                      const it = byId[l.id];
                      const unit = chosenCost({ cost: l.unitPrice, source: l.source }, f.tier, f.usedPct);
                      return (
                        <tr key={l.id} class={l.included ? '' : 'muted'}>
                          <th scope="row">
                            {it.optional ? (
                              <Toggle label={`${it.names[lang]} (${t.optional})`} checked={l.included} onChange={(v) => update((s) => { s.furniture.optional[l.id] = v; })} />
                            ) : (
                              it.names[lang]
                            )}
                            {l.source === 'missing' && <Tag kind="warn">{t.noPrice}</Tag>}
                            {l.stale && <Tag kind="warn">{t.stale}</Tag>}
                            <CheckPrices item={it} />
                          </th>
                          <td class="n">{l.qty}</td>
                          <td class="n">{money(unit)}</td>
                          <td class="n strong">{l.included ? money(chosenCost(l, f.tier, f.usedPct)) : '—'}</td>
                          <td class="n"><Num hideLabel label={`${t.editPrice}: ${it.names[lang]}`} value={f.overrides[l.id] ?? null} placeholder="TRY" onChange={(v) => update((s) => { if (v == null) delete s.furniture.overrides[l.id]; else s.furniture.overrides[l.id] = v; })} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          </details>
          <p class="source-line">{Object.values(data.furniture.sellers ?? {}).map((s) => s.name).join(', ')} · {fmt(t.updatedOn, { date: fmtDate(data.furniture.fetched_at, lang) })}</p>
        </>
      )}
    </Step>
  );
}
