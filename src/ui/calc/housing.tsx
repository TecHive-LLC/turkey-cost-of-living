import type { RoomBucket } from '../../engine/types';
import { roomsFor } from '../../engine/household';
import { districts } from '../../engine/rent';
import { fmt } from '../../i18n/strings';
import { Num, Select, Step, Tag, Toggle, fmtDate, rangeText, useApp } from '../common';
import { cityName, trSlug } from '../names';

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
  return (
    <Step n={3} id="housing" title={t.stepHousing} lead={fmt(t.housingLead, { n: data.rent.listings })}>
      <div class="controls">
        <Select label={t.mode} value={h.mode} onChange={(v) => update((s) => { s.housing.mode = v; })} options={[{ value: 'rent', label: t.modeRent }, { value: 'own', label: t.modeOwn }]} />
        <Select
          label={t.district}
          value={ds.some((d) => d.name === h.district) ? h.district : 'all'}
          onChange={(v) => update((s) => { s.housing.district = v; })}
          options={[{ value: 'all', label: `${t.districtAll} (${fmt(t.listingsIn, { n: data.rent.listings })})` }, ...ds.map((d) => ({ value: d.name, label: `${d.name} (${fmt(t.listingsIn, { n: d.n })})` }))]}
        />
        <Select label={t.rooms} value={h.rooms} onChange={(v) => update((s) => { s.housing.rooms = v; })} options={[{ value: 'auto', label: fmt(t.roomsAuto, { r: suggested }) }, ...ROOM_OPTIONS.map((o) => ({ value: o, label: o }))]} />
      </div>
      {h.mode === 'rent' && (
        <div class="rent-figure">
          <p class="big">{r.basis === 'none' ? '—' : rangeText(r.monthly, money)}</p>
          <p class="hint">
            {r.rooms}, {fmt(t.m2, { m2: r.m2 })}, {fmt(t.basis[r.basis], { n: r.n })}{' '}
            <a href={`https://www.emlakjet.com/kiralik-daire/${slug}`} target="_blank" rel="noopener">{t.searchListings}</a>
          </p>
        </div>
      )}
      <div class="controls">
        {h.mode === 'rent' && <Num label={t.manualRent} value={h.manualRent} placeholder={t.manualHint} suffix="TRY" onChange={(v) => update((s) => { s.housing.manualRent = v; })} />}
        <Num label={t.aidat} value={h.aidat} placeholder={String(aidat?.value ?? 0)} suffix="TRY" onChange={(v) => update((s) => { s.housing.aidat = v; })} />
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
      {h.aidat == null && (!aidat || aidat.status === 'not_found') && <p class="hint"><Tag kind="warn">{t.statusNotFound}</Tag> {t.aidatNote}</p>}
      <p class="source-line">
        {data.rent.source.name}, {cityName(data.city, lang)} · {fmt(t.updatedOn, { date: fmtDate(data.rent.fetched_at, lang) })}
      </p>
    </Step>
  );
}
