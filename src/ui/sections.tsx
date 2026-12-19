import { useMemo } from 'preact/hooks';
import type { Member, OtherKey, RoomBucket } from '../engine/types';
import { adultEquivalents, ageBand, oecdScale, roomsFor } from '../engine/household';
import { availableChains } from '../engine/basket';
import { districts } from '../engine/rent';
import { UNSOURCED } from '../engine/budget';
import { DATA } from '../data';
import { fmt } from '../i18n/strings';
import { newMember } from '../state/state';
import { Num, Select, Step, Tag, Toggle, fmtDate, rangeText, useApp } from './common';

const CHAIN_NAMES: Record<string, string> = {
  bim: 'BİM', a101: 'A101', sok: 'ŞOK', migros: 'Migros', carrefour: 'CarrefourSA', hakmar: 'Hakmar', tarim_kredi: 'Tarım Kredi',
};
export const chainName = (c: string) => (Object.hasOwn(CHAIN_NAMES, c) ? CHAIN_NAMES[c] : c);

/* ---------------- 1. Household ---------------- */

export function Household() {
  const { state, update, t } = useApp();
  const m = state.members;
  const set = (id: string, patch: Partial<Member>) =>
    update((s) => {
      const x = s.members.find((y) => y.id === id);
      if (x) Object.assign(x, patch);
    });
  return (
    <Step n={1} id="household" title={t.stepHousehold} lead={t.householdLead}>
      {m.length === 0 && <p class="empty">{t.emptyHousehold}</p>}
      <ul class="members">
        {m.map((x, i) => {
          const band = ageBand(x.age);
          return (
            <li class="member" key={x.id}>
              <span class={`member-glyph band-${band}`} aria-hidden="true">{x.age}</span>
              <label class="member-name">
                <span class="sr-only">{t.name}</span>
                <input type="text" value={x.name} placeholder={`${t.name} ${i + 1}`} onInput={(e) => set(x.id, { name: (e.target as HTMLInputElement).value.slice(0, 60) })} />
              </label>
              <Num label={t.age} value={x.age} min={0} max={110} onChange={(v) => set(x.id, { age: v ?? 0 })} className="num-age" />
              <Select label={t.sex} value={x.sex} onChange={(v) => set(x.id, { sex: v })} options={[{ value: 'm', label: t.male }, { value: 'f', label: t.female }]} />
              {x.age >= 6 && x.age <= 18 && (
                <Select label={t.school} value={x.school ?? 'state'} onChange={(v) => set(x.id, { school: v })} options={[{ value: 'state', label: t.schoolState }, { value: 'private', label: t.schoolPrivate }, { value: 'none', label: t.schoolNone }]} />
              )}
              {x.age <= 5 && (
                <Select label={t.childcare} value={x.childcare ?? 'none'} onChange={(v) => set(x.id, { childcare: v })} options={[{ value: 'none', label: t.childcareNone }, { value: 'kres', label: t.childcareKres }]} />
              )}
              <div class="member-flags">
                {x.age >= 6 && <Toggle label={t.commute} checked={!!x.commute} onChange={(v) => set(x.id, { commute: v })} />}
                {x.sex === 'f' && x.age >= 14 && x.age <= 50 && <Toggle label={t.pregnant} checked={!!x.pregnant} onChange={(v) => set(x.id, { pregnant: v })} />}
              </div>
              <button class="btn-quiet remove" type="button" onClick={() => update((s) => { s.members = s.members.filter((y) => y.id !== x.id); })}>
                {t.remove}
                <span class="sr-only"> {x.name || `${t.name} ${i + 1}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div class="row-actions">
        <button type="button" class="btn" onClick={() => update((s) => { s.members.push(newMember(30, 'f')); })}>{t.addAdult}</button>
        <button type="button" class="btn" onClick={() => update((s) => { s.members.push(newMember(7, 'm')); })}>{t.addChild}</button>
        <button type="button" class="btn" onClick={() => update((s) => { s.members.push(newMember(1, 'f')); })}>{t.addBaby}</button>
      </div>
      {m.length > 0 && (
        <p class="facts">
          {fmt(t.persons, { n: m.length })} · {fmt(t.ame, { ame: adultEquivalents(m).toFixed(2) })} · {fmt(t.oecd, { v: oecdScale(m).toFixed(1) })}
        </p>
      )}
    </Step>
  );
}

/* ---------------- 2. Food ---------------- */

export function Food() {
  const { state, update, t, lang, money, budget } = useApp();
  const region = state.food.region;
  const chains = useMemo(() => availableChains(DATA, region), [region]);
  const stores = Object.values(DATA.food.regions[region]?.stores ?? {}).reduce((a, b) => a + b, 0);
  const byId = Object.fromEntries(DATA.basket.map((b) => [b.id, b]));
  const groups = [...new Set(budget.basket.map((l) => l.group))];
  return (
    <Step n={2} id="food" title={t.stepFood} lead={fmt(t.foodLead, { n: DATA.basket.length, stores })}>
      <div class="controls">
        <Select label={t.region} value={region} onChange={(v) => update((s) => { s.food.region = v; })} options={[{ value: 'duzce', label: t.regionDuzce }, { value: 'national', label: t.regionNational }]} />
        <Select
          label={t.chain}
          value={chains.some((c) => c.chain === state.food.chain) ? state.food.chain : 'all'}
          onChange={(v) => update((s) => { s.food.chain = v; })}
          options={[{ value: 'all', label: t.chainAll }, ...chains.map((c) => ({ value: c.chain, label: `${chainName(c.chain)} (${c.items}/${DATA.basket.length})` }))]}
        />
      </div>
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
                const chains = DATA.food.items[l.id]?.[region]?.chains;
                const ex = chains && l.chainUsed && Object.hasOwn(chains, l.chainUsed) ? chains[l.chainUsed] : undefined;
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
      <p class="source-line">
        {DATA.food.source.name} · {fmt(t.fetched, { date: fmtDate(DATA.food.fetched_at, lang) })}
      </p>
    </Step>
  );
}

/* ---------------- 3. Housing ---------------- */

const ROOM_OPTIONS: RoomBucket[] = ['1+0', '1+1', '2+1', '3+1', '4+1+'];

export function Housing() {
  const { state, update, t, lang, money, budget } = useApp();
  const h = state.housing;
  const r = budget.rent;
  const ds = districts(DATA);
  const suggested = roomsFor(state.members);
  const cpi = DATA.benchmarks.items.cpi_annual?.value ?? 0;
  const slug = h.district === 'all' ? 'duzce' : `duzce-${h.district.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')}`;
  return (
    <Step n={3} id="housing" title={t.stepHousing} lead={fmt(t.housingLead, { n: DATA.rent.listings })}>
      <div class="controls">
        <Select label={t.mode} value={h.mode} onChange={(v) => update((s) => { s.housing.mode = v; })} options={[{ value: 'rent', label: t.modeRent }, { value: 'own', label: t.modeOwn }]} />
        <Select label={t.district} value={h.district} onChange={(v) => update((s) => { s.housing.district = v; })} options={[{ value: 'all', label: `${t.districtAll} (${fmt(t.listingsIn, { n: DATA.rent.listings })})` }, ...ds.map((d) => ({ value: d.name, label: `${d.name} (${fmt(t.listingsIn, { n: d.n })})` }))]} />
        <Select label={t.rooms} value={h.rooms} onChange={(v) => update((s) => { s.housing.rooms = v; })} options={[{ value: 'auto', label: fmt(t.roomsAuto, { r: suggested }) }, ...ROOM_OPTIONS.map((o) => ({ value: o, label: o }))]} />
      </div>
      {h.mode === 'rent' && (
        <div class="rent-figure">
          <p class="big">{rangeText(r.monthly, money)}</p>
          <p class="hint">
            {r.rooms} · {fmt(t.m2, { m2: r.m2 })} · {fmt(t.basis[r.basis], { n: r.n })}{' '}
            <a href={`https://www.emlakjet.com/kiralik-daire/${slug}`} target="_blank" rel="noopener">{t.searchListings}</a>
          </p>
        </div>
      )}
      <div class="controls">
        {h.mode === 'rent' && <Num label={t.manualRent} value={h.manualRent} placeholder={t.manualHint} suffix="TRY" onChange={(v) => update((s) => { s.housing.manualRent = v; })} />}
        <Num label={t.aidat} value={h.aidat} placeholder={String(DATA.utilities.items.aidat.value)} suffix="TRY" onChange={(v) => update((s) => { s.housing.aidat = v; })} />
        {h.mode === 'rent' && (
          <>
            <Select label={t.deposit} value={String(h.depositMonths)} onChange={(v) => update((s) => { s.housing.depositMonths = Number(v); })} options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: fmt(t.months, { n }) }))} />
            <Num label={t.increase} value={h.increasePct} placeholder={String(cpi)} suffix="%" max={300} onChange={(v) => update((s) => { s.housing.increasePct = v; })} />
          </>
        )}
      </div>
      {h.mode === 'rent' && (
        <>
          <Toggle label={t.agentFee} checked={h.agentFee} onChange={(v) => update((s) => { s.housing.agentFee = v; })} />
          <p class="facts">
            {t.nextYear}: <strong>{money(r.nextYear)}</strong> ({r.increasePct}%)
          </p>
        </>
      )}
      {h.aidat == null && <p class="hint"><Tag kind="warn">{t.statusNotFound}</Tag> {t.aidatNote}</p>}
      <p class="source-line">
        {DATA.rent.source.name} · {fmt(t.fetched, { date: fmtDate(DATA.rent.fetched_at, lang) })}
      </p>
    </Step>
  );
}

/* ---------------- 4. Bills and transport ---------------- */

export function Bills() {
  const { state, update, t, money, budget } = useApp();
  const u = budget.utilities;
  const o = state.utilities.overrides;
  const items = DATA.utilities.items;
  const setO = (k: keyof typeof o, v: number | null) => update((s) => { if (v == null) delete s.utilities.overrides[k]; else s.utilities.overrides[k] = v; });
  const phones = state.members.filter((m) => m.age >= 12).length;
  const passes = state.members.reduce((s, x) => s + (x.commute ? (x.age >= 6 && x.age <= 18 ? 0.5 : x.age >= 19 ? 1 : 0) : 0), 0);
  const tr = state.transport;
  const row = (key: 'electricity' | 'gas' | 'water', label: string, use: string) => (
    <tr>
      <th scope="row">{label}<span class="hint">{use}</span></th>
      <td class="n strong">{rangeText(u[key], money)}</td>
      <td class="n"><Num hideLabel label={`${t.yourBill}: ${label}`} value={o[key] ?? null} placeholder={t.yourBill} onChange={(v) => setO(key, v)} /></td>
    </tr>
  );
  return (
    <Step n={4} id="bills" title={t.stepBills} lead={t.billsLead}>
      <Select label={t.heating} value={state.utilities.heating} onChange={(v) => update((s) => { s.utilities.heating = v; })} options={[{ value: 'gas', label: t.heatingGas }, { value: 'none', label: t.heatingNone }]} />
      <div class="table-wrap">
        <table class="data">
          <tbody>
            {row('electricity', t.electricity, fmt(t.useKwh, { v: u.kwh }))}
            {state.utilities.heating === 'gas' && row('gas', t.gas, fmt(t.useM3, { v: u.gasM3 }))}
            {row('water', t.water, fmt(t.useM3, { v: u.waterM3 }))}
            <tr>
              <th scope="row">{t.internet}</th>
              <td class="n strong">{money(o.internet ?? items.internet_home.value)}</td>
              <td class="n"><Num hideLabel label={`${t.yourBill}: ${t.internet}`} value={o.internet ?? null} placeholder={t.yourBill} onChange={(v) => setO('internet', v)} /></td>
            </tr>
            <tr>
              <th scope="row">{t.mobile}<span class="hint">{phones} × {money(items.mobile_plan.value)}</span></th>
              <td class="n strong">{money(o.mobile ?? phones * items.mobile_plan.value)}</td>
              <td class="n"><Num hideLabel label={`${t.yourBill}: ${t.mobile}`} value={o.mobile ?? null} placeholder={t.yourBill} onChange={(v) => setO('mobile', v)} /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>{t.transport}</h3>
      <div class="controls">
        <Num label={t.pass} value={tr.passPrice} placeholder={String(items.transit_pass.value)} suffix="TRY" onChange={(v) => update((s) => { s.transport.passPrice = v; })} />
        <p class="hint">{fmt(t.passes, { n: passes })}</p>
      </div>
      <Toggle label={t.car} checked={tr.car} onChange={(v) => update((s) => { s.transport.car = v; })} />
      {tr.car && (
        <div class="controls">
          <Num label={t.km} value={tr.kmPerMonth} onChange={(v) => update((s) => { s.transport.kmPerMonth = v ?? 0; })} />
          <Num label={t.consumption} value={tr.litresPer100km} step={0.1} onChange={(v) => update((s) => { s.transport.litresPer100km = v ?? 0; })} />
          <Num label={t.carFixed} value={tr.carFixedMonthly} suffix="TRY" onChange={(v) => update((s) => { s.transport.carFixedMonthly = v ?? 0; })} />
          <p class="hint">{fmt(t.fuelPrice, { v: items.fuel_gasoline.value })}</p>
        </div>
      )}
    </Step>
  );
}

/* ---------------- 5. School ---------------- */

export function School() {
  const { state, update, t } = useApp();
  const e = state.education;
  const items = DATA.utilities.items;
  const kids = state.members.filter((m) => m.age <= 18);
  const hasPrivate = kids.some((k) => k.age >= 6 && k.school === 'private');
  const hasState = kids.some((k) => k.age >= 6 && (k.school ?? 'state') === 'state');
  const hasKres = kids.some((k) => k.age <= 5 && k.childcare === 'kres');
  return (
    <Step n={5} id="school" title={t.stepSchool} lead={t.schoolLead}>
      {!kids.length && <p class="empty">{t.noKids}</p>}
      <div class="controls">
        {hasState && (
          <div>
            <Num label={t.stateSchool} value={e.stateSchoolMonthly} suffix="TRY" onChange={(v) => update((s) => { s.education.stateSchoolMonthly = v ?? 0; })} />
            <p class="hint"><Tag kind="warn">{t.statusNotFound}</Tag> {t.stateSchoolHint}</p>
          </div>
        )}
        {hasPrivate && (
          <div>
            <Num label={t.privateSchool} value={e.privateSchoolYearly} placeholder={String(items.private_school_year.value)} suffix="TRY" onChange={(v) => update((s) => { s.education.privateSchoolYearly = v; })} />
            <p class="hint"><Tag kind="info">{t.statusEstimate}</Tag> {items.private_school_year.source}</p>
          </div>
        )}
        {hasKres && (
          <div>
            <Num label={t.kres} value={e.kresMonthly} placeholder={String(items.kres_private.value)} suffix="TRY" onChange={(v) => update((s) => { s.education.kresMonthly = v; })} />
            <p class="hint"><Tag kind="info">{t.statusEstimate}</Tag> {items.kres_private.source}</p>
          </div>
        )}
      </div>
    </Step>
  );
}

/* ---------------- 6. Other ---------------- */

export function Other() {
  const { state, update, t, money, budget } = useApp();
  const keys: OtherKey[] = ['health', ...UNSOURCED];
  return (
    <Step n={6} id="other" title={t.stepOther} lead={t.otherLead}>
      <div class="table-wrap">
        <table class="data">
          <tbody>
            {keys.map((k) => {
              const cat = budget.categories.find((c) => c.key === k)!;
              const unsourced = UNSOURCED.includes(k) && state.other[k] == null;
              return (
                <tr key={k}>
                  <th scope="row">
                    {t[k]}
                    {k === 'health' && state.other.health == null && <span class="hint">{t.fromShares}</span>}
                    {unsourced && <Tag kind="warn">{t.unsourced}</Tag>}
                  </th>
                  <td class="n strong">{unsourced ? '—' : rangeText(cat.range, money)}</td>
                  <td class="n">
                    <Num hideLabel label={`${t[k]} (TRY / ${t.perMonth})`} value={state.other[k] ?? null} placeholder="TRY" onChange={(v) => update((s) => { if (v == null) delete s.other[k]; else s.other[k] = v; })} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Step>
  );
}

/* ---------------- 7. Furniture ---------------- */

export function Furniture() {
  const { state, update, t, lang, money, budget } = useApp();
  const f = state.furniture;
  const byId = Object.fromEntries(DATA.furnitureItems.map((i) => [i.id, i]));
  const groups = [...new Set(budget.furniture.lines.map((l) => l.group))];
  const tierKey = f.tier === 'budget' ? 'low' : f.tier === 'premium' ? 'high' : 'mid';
  return (
    <Step n={7} id="furniture" title={t.stepFurniture} lead={fmt(t.furnitureLead, { rooms: budget.rent.rooms })}>
      <Toggle label={t.furnitureOn} checked={f.enabled} onChange={(v) => update((s) => { s.furniture.enabled = v; })} />
      {f.enabled && (
        <>
          <div class="controls">
            <Select label={t.tier} value={f.tier} onChange={(v) => update((s) => { s.furniture.tier = v; })} options={[{ value: 'budget', label: t.tierBudget }, { value: 'mid', label: t.tierMid }, { value: 'premium', label: t.tierPremium }]} />
            <Select label={t.spread} value={String(f.spreadMonths)} onChange={(v) => update((s) => { s.furniture.spreadMonths = Number(v); })} options={[{ value: '0', label: t.spreadNone }, ...[6, 12, 24, 36, 48].map((n) => ({ value: String(n), label: fmt(t.months, { n }) }))]} />
          </div>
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
                  {budget.furniture.lines.filter((l) => l.group === g && l.qty > 0).map((l) => {
                    const it = byId[l.id];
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
                        </th>
                        <td class="n">{l.qty}</td>
                        <td class="n">{money(l.unitPrice[tierKey])}</td>
                        <td class="n strong">{l.included ? money(l.cost[tierKey]) : '—'}</td>
                        <td class="n"><Num hideLabel label={`${t.editPrice}: ${it.names[lang]}`} value={f.overrides[l.id] ?? null} placeholder="TRY" onChange={(v) => update((s) => { if (v == null) delete s.furniture.overrides[l.id]; else s.furniture.overrides[l.id] = v; })} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
          <p class="source-line">Akakçe · {fmt(t.fetched, { date: fmtDate(DATA.furniture.fetched_at, lang) })}</p>
        </>
      )}
    </Step>
  );
}

/* ---------------- 8. Sources ---------------- */

export function Sources() {
  const { t, lang } = useApp();
  const st = (s: string) => (s === 'official' ? <Tag kind="ok">{t.statusOfficial}</Tag> : s === 'not_found' ? <Tag kind="warn">{t.statusNotFound}</Tag> : <Tag kind="info">{t.statusEstimate}</Tag>);
  const curated = [...Object.entries(DATA.utilities.items), ...Object.entries(DATA.benchmarks.items)];
  const isGlobal = (src: string) => /numbeo|exchangerate/i.test(src);
  const live = [
    { name: DATA.food.source.name, url: DATA.food.source.url, date: DATA.food.fetched_at },
    { name: DATA.rent.source.name, url: DATA.rent.source.url, date: DATA.rent.fetched_at },
    { name: 'Akakçe', url: 'https://www.akakce.com/', date: DATA.furniture.fetched_at },
    ...DATA.fx.sources.map((s) => ({ name: s.name, url: s.url, date: DATA.fx.fetched_at })),
  ];
  const sh = DATA.benchmarks.shares;
  const list = (global: boolean) => (
    <ul class="sources">
      {live.filter((s) => isGlobal(s.name) === global).map((s) => (
        <li key={s.name}><a href={s.url} target="_blank" rel="noopener">{s.name}</a> <span class="hint">{fmt(t.fetched, { date: fmtDate(s.date, lang) })}</span></li>
      ))}
      {curated.filter(([, v]) => isGlobal(v.source) === global).map(([k, v]) => (
        <li key={k}>
          {st(v.status)} {v.url ? <a href={v.url} target="_blank" rel="noopener">{v.source}</a> : v.source}
          <span class="hint"> {k.replace(/_/g, ' ')} = {typeof v.value === 'number' ? v.value.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-GB') : v.value} {v.unit} ({v.date})</span>
        </li>
      ))}
      {!global && sh && (
        <li>
          <Tag kind="ok">{t.statusOfficial}</Tag> <a href={sh.url} target="_blank" rel="noopener">{sh.source}</a>
          <span class="hint"> {Object.entries(sh.groups).map(([g, v]) => `${g} ${v}%`).join(', ')}</span>
        </li>
      )}
    </ul>
  );
  return (
    <Step n={8} id="sources" title={t.stepSources} lead={t.sourcesLead}>
      <h3>{t.localSources}</h3>
      {list(false)}
      <h3>{t.globalSources}</h3>
      {list(true)}
      <h3>{t.assumptions}</h3>
      <ul class="assumptions">{t.assumptionList.map((a) => <li key={a}>{a}</li>)}</ul>
      <p class="disclaimer">{t.disclaimer}</p>
    </Step>
  );
}
