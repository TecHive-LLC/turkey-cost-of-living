import type { OtherKey } from '../../engine/types';
import type { CitedValue } from '../../engine/data-types';
import { UNSOURCED, val } from '../../engine/budget';
import { fmt } from '../../i18n/strings';
import { Num, Select, Step, Tag, Toggle, rangeText, useApp } from '../common';
import { cityName } from '../names';

/** Where a curated figure came from, in one short line. */
export function Cited({ v }: { v: CitedValue | undefined }) {
  const { t, lang, data } = useApp();
  const city = cityName(data.city, lang);
  if (!v || v.value == null) return <span class="hint"><Tag kind="warn">{t.statusNotFound}</Tag> {fmt(t.cityNotFound, { city })}</span>;
  const tag = v.fallback ? <Tag kind="warn">{t.statusEstimate}</Tag> : v.status === 'official' ? <Tag kind="ok">{t.statusOfficial}</Tag> : v.status === 'not_found' ? <Tag kind="warn">{t.statusNotFound}</Tag> : <Tag kind="info">{t.statusEstimate}</Tag>;
  return (
    <span class="hint">
      {tag} {v.fallback ? fmt(t.fallbackNote, { city }) : v.url ? <a href={v.url} target="_blank" rel="noopener">{v.source}</a> : v.source}
    </span>
  );
}

export function Bills() {
  const { state, update, t, money, budget, data } = useApp();
  const u = budget.utilities;
  const o = state.utilities.overrides;
  const items = data.utilities.items;
  const v = (k: string) => val(data, k);
  const setO = (k: keyof typeof o, x: number | null) => update((s) => { if (x == null) delete s.utilities.overrides[k]; else s.utilities.overrides[k] = x; });
  const phones = state.members.filter((m) => m.age >= 12).length;
  const passes = state.members.reduce((s, x) => s + (x.commute ? (x.age >= 6 && x.age <= 18 ? 0.5 : x.age >= 19 ? 1 : 0) : 0), 0);
  const tr = state.transport;
  const row = (key: 'electricity' | 'gas' | 'water', label: string, use: string, cite?: CitedValue) => (
    <tr>
      <th scope="row">{label}<span class="hint">{use}</span>{cite && o[key] == null && <Cited v={cite} />}</th>
      <td class="n strong">{rangeText(u[key], money)}</td>
      <td class="n"><Num hideLabel label={`${t.yourBill}: ${label}`} value={o[key] ?? null} placeholder={t.yourBill} onChange={(x) => setO(key, x)} /></td>
    </tr>
  );
  return (
    <Step n={4} id="bills" title={t.stepBills} lead={t.billsLead}>
      <Select label={t.heating} value={state.utilities.heating} onChange={(x) => update((s) => { s.utilities.heating = x; })} options={[{ value: 'gas', label: t.heatingGas }, { value: 'none', label: t.heatingNone }]} />
      <div class="table-wrap">
        <table class="data">
          <tbody>
            {row('electricity', t.electricity, fmt(t.useKwh, { v: u.kwh }))}
            {state.utilities.heating === 'gas' && row('gas', t.gas, fmt(t.useM3, { v: u.gasM3 }))}
            {row('water', t.water, fmt(t.useM3, { v: u.waterM3 }), items.water_price)}
            <tr>
              <th scope="row">{t.internet}{o.internet == null && <Cited v={items.internet_home} />}</th>
              <td class="n strong">{money(o.internet ?? v('internet_home'))}</td>
              <td class="n"><Num hideLabel label={`${t.yourBill}: ${t.internet}`} value={o.internet ?? null} placeholder={t.yourBill} onChange={(x) => setO('internet', x)} /></td>
            </tr>
            <tr>
              <th scope="row">{t.mobile}<span class="hint">{phones} × {money(v('mobile_plan'))}</span></th>
              <td class="n strong">{money(o.mobile ?? phones * v('mobile_plan'))}</td>
              <td class="n"><Num hideLabel label={`${t.yourBill}: ${t.mobile}`} value={o.mobile ?? null} placeholder={t.yourBill} onChange={(x) => setO('mobile', x)} /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>{t.transport}</h3>
      <div class="controls">
        <div>
          <Num label={t.pass} value={tr.passPrice} placeholder={String(v('transit_pass'))} suffix="TRY" onChange={(x) => update((s) => { s.transport.passPrice = x; })} />
          {tr.passPrice == null && <Cited v={items.transit_pass} />}
        </div>
        <p class="hint">{fmt(t.passes, { n: passes })}</p>
      </div>
      <Toggle label={t.car} checked={tr.car} onChange={(x) => update((s) => { s.transport.car = x; })} />
      {tr.car && (
        <div class="controls">
          <Num label={t.km} value={tr.kmPerMonth} onChange={(x) => update((s) => { s.transport.kmPerMonth = x ?? 0; })} />
          <Num label={t.consumption} value={tr.litresPer100km} step={0.1} onChange={(x) => update((s) => { s.transport.litresPer100km = x ?? 0; })} />
          <Num label={t.carFixed} value={tr.carFixedMonthly} suffix="TRY" onChange={(x) => update((s) => { s.transport.carFixedMonthly = x ?? 0; })} />
          <p class="hint">{fmt(t.fuelPrice, { v: v('fuel_gasoline') })}</p>
        </div>
      )}
    </Step>
  );
}

export function School() {
  const { state, update, t, data } = useApp();
  const e = state.education;
  const items = data.utilities.items;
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
            <Num label={t.privateSchool} value={e.privateSchoolYearly} placeholder={String(items.private_school_year?.value ?? '')} suffix="TRY" onChange={(v) => update((s) => { s.education.privateSchoolYearly = v; })} />
            {e.privateSchoolYearly == null && <Cited v={items.private_school_year} />}
          </div>
        )}
        {hasKres && (
          <div>
            <Num label={t.kres} value={e.kresMonthly} placeholder={String(items.kres_private?.value ?? '')} suffix="TRY" onChange={(v) => update((s) => { s.education.kresMonthly = v; })} />
            {e.kresMonthly == null && <Cited v={items.kres_private} />}
          </div>
        )}
      </div>
    </Step>
  );
}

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
