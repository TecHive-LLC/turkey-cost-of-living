import type { Member } from '../../engine/types';
import { adultEquivalents, ageBand, oecdScale } from '../../engine/household';
import { fmt } from '../../i18n/strings';
import { newMember } from '../../state/state';
import { CITIES } from '../../data/assemble';
import { Num, Select, Step, Toggle, useApp } from '../common';

export function Where() {
  const { state, update, t, lang } = useApp();
  const m = state.members;
  const set = (id: string, patch: Partial<Member>) =>
    update((s) => {
      const x = s.members.find((y) => y.id === id);
      if (x) Object.assign(x, patch);
    });
  const cities = [...CITIES].sort((a, b) => a.names[lang].localeCompare(b.names[lang], lang));
  return (
    <Step n={1} id="household" title={t.stepWhere} lead={t.whereLead}>
      <div class="controls city-pick">
        <Select
          label={t.city}
          value={state.city}
          onChange={(v) => update((s) => { s.city = v; s.housing.district = 'all'; })}
          options={cities.map((c) => ({ value: c.id, label: c.names[lang] }))}
        />
      </div>
      <h3>{t.stepHousehold}</h3>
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
          {fmt(t.persons, { n: m.length })}, {fmt(t.ame, { ame: adultEquivalents(m).toFixed(2) })}, {fmt(t.oecd, { v: oecdScale(m).toFixed(1) })}
        </p>
      )}
    </Step>
  );
}
