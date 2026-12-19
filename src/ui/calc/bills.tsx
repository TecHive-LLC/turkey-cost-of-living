import type { ComponentType } from 'preact';
import type { OtherKey } from '../../engine/types';
import type { CitedValue } from '../../engine/data-types';
import { UNSOURCED, val } from '../../engine/budget';
import { fmt } from '../../i18n/strings';
import { Step, Tag, rangeText, useApp } from '../common';
import { MoneyField, Segmented, Stepper, Switch } from '../fields';
import { Bus, CAT_ICON, Car, Droplets, Flame, GraduationCap, Ico, Smartphone, Wifi, X, Zap } from '../icons';
import { cityName } from '../names';

/** Where a curated figure came from, in one short line. */
export function Cited({ v }: { v: CitedValue | undefined }) {
  const { t, lang, data } = useApp();
  const city = cityName(data.city, lang);
  if (!v || v.value == null) return <span class="cite"><Tag kind="warn">{t.statusNotFound}</Tag> {fmt(t.cityNotFound, { city })}</span>;
  const tag = v.fallback ? <Tag kind="warn">{t.statusEstimate}</Tag> : v.status === 'official' ? <Tag kind="ok">{t.statusOfficial}</Tag> : v.status === 'not_found' ? <Tag kind="warn">{t.statusNotFound}</Tag> : <Tag kind="info">{t.statusEstimate}</Tag>;
  return (
    <span class="cite">
      {tag} {v.fallback ? fmt(t.fallbackNote, { city }) : v.url ? <a href={v.url} target="_blank" rel="noopener">{v.source}</a> : v.source}
    </span>
  );
}

/** One bill: icon, what it is and how much is used, our estimate, and a field for the real bill. */
function BillRow({ icon, label, use, estimate, cite, value, onChange }: {
  icon: ComponentType<any>; label: string; use?: string; estimate: string; cite?: CitedValue; value: number | null; onChange: (v: number | null) => void;
}) {
  const { t } = useApp();
  return (
    <li class="bill">
      <span class="bill-icon" aria-hidden="true"><Ico as={icon} size={22} /></span>
      <div class="bill-what">
        <p class="bill-name">{label}</p>
        {use && <p class="hint">{use}</p>}
        {cite && value == null && <Cited v={cite} />}
      </div>
      <p class={`bill-est ${value != null ? 'replaced' : ''}`}>
        <span class="sr-only">{t.estimate}: </span>
        {estimate}
      </p>
      <MoneyField hideLabel className="compact" label={`${t.yourBill}: ${label}`} value={value} unit={t.perMonthShort} onChange={onChange} />
    </li>
  );
}

export function Bills() {
  const { state, update, t, money, budget, data } = useApp();
  const u = budget.utilities;
  const o = state.utilities.overrides;
  const items = data.utilities.items;
  const v = (k: string) => val(data, k);
  const setO = (k: keyof typeof o) => (x: number | null) => update((s) => { if (x == null) delete s.utilities.overrides[k]; else s.utilities.overrides[k] = x; });
  const phones = state.members.filter((m) => m.age >= 12).length;
  const passes = state.members.reduce((s, x) => s + (x.commute ? (x.age >= 6 && x.age <= 18 ? 0.5 : x.age >= 19 ? 1 : 0) : 0), 0);
  const tr = state.transport;
  return (
    <Step id="bills" title={t.stepBills} lead={t.billsLead}>
      <Segmented label={t.heating} value={state.utilities.heating} onChange={(x) => update((s) => { s.utilities.heating = x; })} options={[{ value: 'gas', label: t.heatingGas, icon: Flame }, { value: 'none', label: t.heatingNone, icon: X }]} />
      <div class="bills-head" aria-hidden="true"><span /><span /><span>{t.estimate}</span><span>{t.yourBill}</span></div>
      <ul class="bills">
        <BillRow icon={Zap} label={t.electricity} use={fmt(t.useKwh, { v: u.kwh })} estimate={rangeText(u.electricity, money)} value={o.electricity ?? null} onChange={setO('electricity')} />
        {state.utilities.heating === 'gas' && <BillRow icon={Flame} label={t.gas} use={fmt(t.useM3, { v: u.gasM3 })} estimate={rangeText(u.gas, money)} value={o.gas ?? null} onChange={setO('gas')} />}
        <BillRow icon={Droplets} label={t.water} use={fmt(t.useM3, { v: u.waterM3 })} estimate={rangeText(u.water, money)} cite={items.water_price} value={o.water ?? null} onChange={setO('water')} />
        <BillRow icon={Wifi} label={t.internet} estimate={money(v('internet_home'))} cite={items.internet_home} value={o.internet ?? null} onChange={setO('internet')} />
        <BillRow icon={Smartphone} label={t.mobile} use={`${phones} × ${money(v('mobile_plan'))}`} estimate={money(phones * v('mobile_plan'))} value={o.mobile ?? null} onChange={setO('mobile')} />
      </ul>

      <h3><Ico as={Bus} size={20} />{t.transport}</h3>
      <div class="field-grid">
        <MoneyField
          label={t.pass}
          value={tr.passPrice}
          fallback={v('transit_pass')}
          unit={t.perMonthShort}
          hint={<>{fmt(t.passes, { n: passes })}{tr.passPrice == null && <> <Cited v={items.transit_pass} /></>}</>}
          onChange={(x) => update((s) => { s.transport.passPrice = x; })}
        />
      </div>
      <Switch label={<><Ico as={Car} size={18} /> {t.car}</>} checked={tr.car} onChange={(x) => update((s) => { s.transport.car = x; })} />
      {tr.car && (
        <div class="field-grid sub-fields">
          <Stepper label={t.km} value={tr.kmPerMonth} step={100} max={20000} unit="km" onChange={(x) => update((s) => { s.transport.kmPerMonth = x; })} />
          <Stepper label={t.consumption} value={tr.litresPer100km} step={0.5} decimals={1} min={1} max={40} unit="L" hint={fmt(t.fuelPrice, { v: v('fuel_gasoline') })} onChange={(x) => update((s) => { s.transport.litresPer100km = x; })} />
          <MoneyField label={t.carFixed} value={tr.carFixedMonthly} required unit={t.perMonthShort} onChange={(x) => update((s) => { s.transport.carFixedMonthly = x ?? 0; })} />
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
    <Step id="school" title={t.stepSchool} lead={t.schoolLead}>
      {!kids.length && <p class="empty"><Ico as={GraduationCap} size={22} />{t.noKids}</p>}
      {kids.length > 0 && !hasState && !hasPrivate && !hasKres && <p class="empty"><Ico as={GraduationCap} size={22} />{t.noSchoolCosts}</p>}
      <div class="field-grid">
        {hasState && (
          <MoneyField
            label={t.stateSchool}
            value={e.stateSchoolMonthly}
            required
            unit={t.perMonthShort}
            hint={<><Tag kind="warn">{t.statusNotFound}</Tag> {t.stateSchoolHint}</>}
            onChange={(v) => update((s) => { s.education.stateSchoolMonthly = v ?? 0; })}
          />
        )}
        {hasPrivate && (
          <MoneyField
            label={t.privateSchool}
            value={e.privateSchoolYearly}
            fallback={items.private_school_year?.value ?? null}
            unit={t.perYearShort}
            hint={e.privateSchoolYearly == null ? <Cited v={items.private_school_year} /> : undefined}
            onChange={(v) => update((s) => { s.education.privateSchoolYearly = v; })}
          />
        )}
        {hasKres && (
          <MoneyField
            label={t.kres}
            value={e.kresMonthly}
            fallback={items.kres_private?.value ?? null}
            unit={t.perMonthShort}
            hint={e.kresMonthly == null ? <Cited v={items.kres_private} /> : undefined}
            onChange={(v) => update((s) => { s.education.kresMonthly = v; })}
          />
        )}
      </div>
    </Step>
  );
}

export function Other() {
  const { state, update, t, money, budget } = useApp();
  const keys: OtherKey[] = ['health', ...UNSOURCED];
  return (
    <Step id="other" title={t.stepOther} lead={t.otherLead}>
      <ul class="bills other">
        {keys.map((k) => {
          const cat = budget.categories.find((c) => c.key === k)!;
          const unsourced = UNSOURCED.includes(k) && state.other[k] == null;
          return (
            <li class={`bill ${unsourced ? 'is-empty' : ''}`} key={k}>
              <span class="bill-icon" aria-hidden="true"><Ico as={CAT_ICON[k]} size={22} /></span>
              <div class="bill-what">
                <p class="bill-name">{t[k]}</p>
                {k === 'health' && state.other.health == null && <p class="hint">{t.fromShares}</p>}
                {unsourced && <Tag kind="warn">{t.unsourced}</Tag>}
              </div>
              <p class={`bill-est ${state.other[k] != null ? 'replaced' : ''}`}>{unsourced ? '—' : rangeText(cat.range, money)}</p>
              <MoneyField hideLabel className="compact" label={`${t[k]} (${t.perMonthShort})`} value={state.other[k] ?? null} unit={t.perMonthShort} onChange={(v) => update((s) => { if (v == null) delete s.other[k]; else s.other[k] = v; })} />
            </li>
          );
        })}
      </ul>
    </Step>
  );
}
