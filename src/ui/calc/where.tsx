import type { Member } from '../../engine/types';
import { adultEquivalents, oecdScale } from '../../engine/household';
import { fmt } from '../../i18n/strings';
import { newMember } from '../../state/state';
import { CITIES } from '../../data/assemble';
import { Step, useApp } from '../common';
import { Segmented, Stepper, Switch } from '../fields';
import { CityCombobox } from '../pickers';
import { AR_YEARS, arUnit } from '../names';
import { Baby, Ico, Plus, Smile, Trash2, User, Users, memberIcon } from '../icons';

export function Where() {
  const { state, update, t, lang } = useApp();
  const m = state.members;
  const set = (id: string, patch: Partial<Member>) =>
    update((s) => {
      const x = s.members.find((y) => y.id === id);
      if (x) Object.assign(x, patch);
    });
  const cities = [...CITIES]
    .sort((a, b) => a.names[lang].localeCompare(b.names[lang], lang))
    .map((c) => ({ id: c.id, name: c.names[lang], alt: c.names.tr, plate: c.plate }));
  const add = (age: number, sex: 'm' | 'f') => update((s) => { s.members.push(newMember(age, sex)); });
  return (
    <Step id="where" title={t.stepWhere} lead={t.whereLead}>
      <CityCombobox
        label={t.city}
        value={state.city}
        cities={cities}
        onChange={(v) => update((s) => { s.city = v; s.housing.district = 'all'; })}
        noMatch={(q) => fmt(t.noCityMatch, { q })}
        hint={t.cityHint}
      />

      <div class="section-head">
        <h3><Ico as={Users} size={20} />{t.stepHousehold}</h3>
        {m.length > 0 && <p class="facts">{fmt(t.persons, { n: m.length })}, {fmt(t.ame, { ame: adultEquivalents(m).toFixed(2) })}, {fmt(t.oecd, { v: oecdScale(m).toFixed(1) })}</p>}
      </div>
      {m.length === 0 && <p class="empty"><Ico as={Users} size={22} />{t.emptyHousehold}</p>}
      <ul class="members">
        {m.map((x, i) => {
          const who = x.name || `${t.name} ${i + 1}`;
          return (
            <li class={`member ${x.age <= 5 ? 'is-small' : x.age <= 18 ? 'is-kid' : ''}`} key={x.id}>
              <div class="member-top">
                <span class="avatar" aria-hidden="true">
                  <Ico as={memberIcon(x.age)} size={22} />
                </span>
                <label class="member-name">
                  <span class="sr-only">{t.name}</span>
                  <input type="text" value={x.name} placeholder={`${t.name} ${i + 1}`} onInput={(e) => set(x.id, { name: (e.target as HTMLInputElement).value.slice(0, 60) })} />
                </label>
                <button class="icon-btn remove" type="button" onClick={() => update((s) => { s.members = s.members.filter((y) => y.id !== x.id); })} title={`${t.remove}: ${who}`}>
                  <Ico as={Trash2} size={17} />
                  <span class="sr-only">{t.remove}: {who}</span>
                </button>
              </div>
              <div class="member-fields">
                <Stepper label={t.age} value={x.age} min={0} max={110} unit={lang === 'ar' ? arUnit(x.age, AR_YEARS) : t.years} onChange={(v) => set(x.id, { age: v })} className="age" />
                <Segmented label={t.sex} value={x.sex} onChange={(v) => set(x.id, { sex: v })} options={[{ value: 'f', label: t.female }, { value: 'm', label: t.male }]} />
                {x.age >= 6 && x.age <= 18 && (
                  <Segmented label={t.school} value={x.school ?? 'state'} onChange={(v) => set(x.id, { school: v })} options={[{ value: 'state', label: t.schoolState }, { value: 'private', label: t.schoolPrivate }, { value: 'none', label: t.schoolNone }]} />
                )}
                {x.age <= 5 && (
                  <Segmented label={t.childcare} value={x.childcare ?? 'none'} onChange={(v) => set(x.id, { childcare: v })} options={[{ value: 'none', label: t.childcareNone }, { value: 'kres', label: t.childcareKres }]} />
                )}
              </div>
              {(x.age >= 6 || (x.sex === 'f' && x.age >= 14 && x.age <= 50)) && (
                <div class="member-flags">
                  {x.age >= 6 && <Switch label={t.commute} checked={!!x.commute} onChange={(v) => set(x.id, { commute: v })} />}
                  {x.sex === 'f' && x.age >= 14 && x.age <= 50 && <Switch label={t.pregnant} checked={!!x.pregnant} onChange={(v) => set(x.id, { pregnant: v })} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div class="add-row">
        <button type="button" class="btn btn-add" onClick={() => add(30, 'f')}><Ico as={Plus} size={16} /><Ico as={User} size={18} />{t.addAdult}</button>
        <button type="button" class="btn btn-add" onClick={() => add(7, 'm')}><Ico as={Plus} size={16} /><Ico as={Smile} size={18} />{t.addChild}</button>
        <button type="button" class="btn btn-add" onClick={() => add(1, 'f')}><Ico as={Plus} size={16} /><Ico as={Baby} size={18} />{t.addBaby}</button>
      </div>
    </Step>
  );
}
