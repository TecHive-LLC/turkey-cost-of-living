import type { RoomBucket } from '../../engine/types';
import { roomsFor } from '../../engine/household';
import { districts } from '../../engine/rent';
import { fmt } from '../../i18n/strings';
import { Step, Tag, fmtDate, rangeText, useApp } from '../common';
import { MoneyField, Segmented, SelectField, Stepper, Switch } from '../fields';
import { ExternalLink, House, Ico, KeyRound } from '../icons';
import { AR_MONTHS, arUnit, cityName, trSlug } from '../names';

const ROOM_OPTIONS: RoomBucket[] = ['1+0', '1+1', '2+1', '3+1', '4+1+'];

export function Housing() {
  const { state, update, t, lang, money, budget, data } = useApp();
  const h = state.housing;
  const r = budget.rent;
  const ds = districts(data);
  const suggested = roomsFor(state.members);
  const cpi = data.benchmarks.items.cpi_annual?.value ?? 0;
  const aidat = data.utilities.items.aidat;
  const base = data.city.emlakjet;
  const slug = h.district === 'all' ? base : `${base}-${trSlug(h.district)}`;
  const rent = h.mode === 'rent';
  return (
    <Step id="housing" title={t.stepHousing} lead={fmt(t.housingLead, { n: data.rent.listings })}>
      <div class="field-grid">
        <Segmented label={t.mode} value={h.mode} onChange={(v) => update((s) => { s.housing.mode = v; })} options={[{ value: 'rent', label: t.modeRent, icon: KeyRound }, { value: 'own', label: t.modeOwn, icon: House }]} />
        <SelectField
          label={t.district}
          value={ds.some((d) => d.name === h.district) ? h.district : 'all'}
          onChange={(v) => update((s) => { s.housing.district = v; })}
          options={[{ value: 'all', label: `${t.districtAll} (${fmt(t.listingsIn, { n: data.rent.listings })})` }, ...ds.map((d) => ({ value: d.name, label: `${d.name} (${fmt(t.listingsIn, { n: d.n })})` }))]}
        />
        <SelectField label={t.rooms} value={h.rooms} onChange={(v) => update((s) => { s.housing.rooms = v; })} options={[{ value: 'auto', label: fmt(t.roomsAuto, { r: suggested }) }, ...ROOM_OPTIONS.map((o) => ({ value: o, label: o }))]} />
      </div>
      {rent && (
        <div class="feature-figure">
          <p class="ff-label">{t.marketRent}</p>
          <p class="big">{r.basis === 'none' ? '—' : rangeText(r.monthly, money)}</p>
          <p class="hint">{r.rooms}, {fmt(t.m2, { m2: r.m2 })}, {fmt(t.basis[r.basis], { n: r.n })}</p>
          <a class="ext" href={`https://www.emlakjet.com/kiralik-daire/${slug}`} target="_blank" rel="noopener">
            {t.searchListings}
            <Ico as={ExternalLink} size={14} />
          </a>
        </div>
      )}
      <div class="field-grid">
        {rent && <MoneyField label={t.manualRent} value={h.manualRent} unit={t.perMonthShort} hint={t.manualHint} onChange={(v) => update((s) => { s.housing.manualRent = v; })} />}
        <MoneyField
          label={t.aidat}
          value={h.aidat}
          fallback={aidat?.value ?? 0}
          unit={t.perMonthShort}
          hint={h.aidat == null && (!aidat || aidat.status === 'not_found') ? <><Tag kind="warn">{t.statusNotFound}</Tag> {t.aidatNote}</> : undefined}
          onChange={(v) => update((s) => { s.housing.aidat = v; })}
        />
        {rent && <Stepper label={t.deposit} value={h.depositMonths} min={0} max={3} unit={lang === 'ar' ? arUnit(h.depositMonths, AR_MONTHS) : t.monthsUnit} onChange={(v) => update((s) => { s.housing.depositMonths = v; })} />}
        {rent && <MoneyField kind="percent" label={t.increase} value={h.increasePct} fallback={cpi} max={300} hint={`${t.nextYear}: ${money(r.nextYear)} (${r.increasePct}%)`} onChange={(v) => update((s) => { s.housing.increasePct = v; })} />}
      </div>
      {rent && <Switch label={t.agentFee} checked={h.agentFee} onChange={(v) => update((s) => { s.housing.agentFee = v; })} />}
      <p class="source-line">
        {data.rent.source.name}, {cityName(data.city, lang)}, {fmt(t.updatedOn, { date: fmtDate(data.rent.fetched_at, lang) })}
      </p>
    </Step>
  );
}
