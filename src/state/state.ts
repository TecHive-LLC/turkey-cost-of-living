import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { AppState, Lang, Member } from '../engine/types';
import { BASKET, DEFAULT_CITY, FURNITURE_ITEMS, cityById } from '../data/assemble';

export const APP_ID = 'turkey-cost-of-living';
/** Files exported by v1 (Düzce only) are still accepted. */
const OLD_APP_IDS = ['duzce-cost-of-living'];
export const MAX_LINK = 6000; // above this, suggest a JSON file instead of a link

let seq = 0;
export const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

export function newMember(age: number, sex: 'm' | 'f', name = ''): Member {
  return { id: newId(), name, age, sex, school: 'state', childcare: 'none', commute: age >= 19 && age <= 64 };
}

export function defaultState(lang: Lang = 'en', city = DEFAULT_CITY): AppState {
  return {
    v: 2,
    title: '',
    city,
    lang,
    currency: 'TRY',
    members: [newMember(35, 'm'), newMember(33, 'f'), newMember(8, 'm'), newMember(4, 'f')],
    food: { region: 'city', chain: 'all', overrides: {}, qty: {} },
    housing: { mode: 'rent', district: 'all', rooms: 'auto', manualRent: null, aidat: null, depositMonths: 2, agentFee: true, increasePct: null },
    utilities: { heating: 'gas', overrides: {} },
    transport: { car: false, kmPerMonth: 800, litresPer100km: 7, carFixedMonthly: 3000, passPrice: null },
    education: { stateSchoolMonthly: 0, privateSchoolYearly: null, kresMonthly: null },
    other: {},
    furniture: { enabled: true, tier: 'mid', usedPct: 50, seller: 'all', spreadMonths: 24, optional: {}, overrides: {}, qty: {} },
    notes: '',
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Money and quantities: finite, non-negative and below a sane ceiling (a crafted link must not produce NaN/∞ totals). */
const MAX_NUM = 1e9;
const okNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= MAX_NUM;
const num = (x: unknown, d: number) => (okNum(x) ? x : d);
const numOrNull = (x: unknown) => (okNum(x) ? x : null);
const str = <T extends string>(x: unknown, allowed: readonly T[], d: T): T => (allowed.includes(x as T) ? (x as T) : d);
const numRecord = (x: unknown): Record<string, number> =>
  isObj(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => okNum(v))) as Record<string, number> : {};
const FOOD_IDS = new Set(BASKET.map((b) => b.id));
const FURN_IDS = new Set(FURNITURE_ITEMS.map((i) => i.id));
/** Quantities the user set: only known items, capped (a month's food ≤ 1000 units, ≤ 50 pieces of furniture). */
const qtyRecord = (x: unknown, ids: Set<string>, max: number, whole: boolean): Record<string, number> =>
  Object.fromEntries(
    Object.entries(numRecord(x))
      .filter(([k]) => ids.has(k))
      .map(([k, v]) => [k, Math.min(max, whole ? Math.round(v) : Math.round(v * 100) / 100)]),
  );

/**
 * Validate an untrusted state (from a link or an imported file) against the schema, filling defaults.
 * Unknown keys are dropped; wrong types fall back to defaults. Throws only if it is not a state at all.
 * Version 1 states (Düzce only, region 'duzce') are migrated to city 'duzce'.
 */
export function sanitize(input: unknown): AppState {
  if (!isObj(input) || (input.v !== 1 && input.v !== 2)) throw new Error('not-a-state');
  const d = defaultState();
  const s = input;
  const v1 = input.v === 1;
  const city = !v1 && typeof s.city === 'string' && cityById(s.city) ? s.city : DEFAULT_CITY;
  const members = Array.isArray(s.members)
    ? s.members.slice(0, 20).filter(isObj).map((m) => ({
        id: typeof m.id === 'string' ? m.id.slice(0, 40) : newId(),
        name: typeof m.name === 'string' ? m.name.slice(0, 60) : '',
        age: Math.min(110, Math.max(0, Math.round(typeof m.age === 'number' && Number.isFinite(m.age) ? m.age : 30))),
        sex: str(m.sex, ['m', 'f'] as const, 'm'),
        pregnant: m.pregnant === true,
        school: str(m.school, ['none', 'state', 'private'] as const, 'state'),
        childcare: str(m.childcare, ['none', 'kres'] as const, 'none'),
        commute: m.commute === true,
      }))
    : d.members;
  const f = isObj(s.food) ? s.food : {};
  const h = isObj(s.housing) ? s.housing : {};
  const u = isObj(s.utilities) ? s.utilities : {};
  const t = isObj(s.transport) ? s.transport : {};
  const e = isObj(s.education) ? s.education : {};
  const fu = isObj(s.furniture) ? s.furniture : {};
  return {
    v: 2,
    city,
    title: typeof s.title === 'string' ? s.title.slice(0, 120) : '',
    lang: str(s.lang, ['en', 'tr', 'ar'] as const, 'en'),
    currency: typeof s.currency === 'string' && /^[A-Z]{3}$/.test(s.currency) ? s.currency : 'TRY',
    members,
    food: {
      region: f.region === 'national' ? 'national' : 'city',
      chain: typeof f.chain === 'string' && /^[a-z_0-9]{1,20}$/.test(f.chain) ? f.chain : 'all',
      overrides: numRecord(f.overrides),
      qty: qtyRecord(f.qty, FOOD_IDS, 1000, false),
    },
    housing: {
      mode: str(h.mode, ['rent', 'own'] as const, 'rent'),
      district: typeof h.district === 'string' ? h.district.slice(0, 40) : d.housing.district,
      rooms: str(h.rooms, ['auto', '1+0', '1+1', '2+1', '3+1', '4+1+'] as const, 'auto'),
      manualRent: numOrNull(h.manualRent),
      aidat: numOrNull(h.aidat),
      depositMonths: Math.min(3, Math.max(0, num(h.depositMonths, 2))),
      agentFee: h.agentFee !== false,
      increasePct: numOrNull(h.increasePct),
    },
    utilities: {
      heating: str(u.heating, ['gas', 'none'] as const, 'gas'),
      overrides: numRecord(u.overrides),
    },
    transport: {
      car: t.car === true,
      kmPerMonth: num(t.kmPerMonth, d.transport.kmPerMonth),
      litresPer100km: num(t.litresPer100km, d.transport.litresPer100km),
      carFixedMonthly: num(t.carFixedMonthly, d.transport.carFixedMonthly),
      passPrice: numOrNull(t.passPrice),
    },
    education: {
      stateSchoolMonthly: num(e.stateSchoolMonthly, 0),
      privateSchoolYearly: numOrNull(e.privateSchoolYearly),
      kresMonthly: numOrNull(e.kresMonthly),
    },
    other: numRecord(s.other),
    furniture: {
      enabled: fu.enabled !== false,
      tier: str(fu.tier, ['budget', 'mid', 'premium', 'used'] as const, 'mid'),
      usedPct: Math.min(90, Math.max(10, Math.round(num(fu.usedPct, 50)))),
      seller: typeof fu.seller === 'string' && /^[a-z]{2,12}$/.test(fu.seller) ? fu.seller : 'all',
      spreadMonths: Math.min(120, Math.max(0, Math.round(num(fu.spreadMonths, 24)))),
      optional: isObj(fu.optional) ? Object.fromEntries(Object.entries(fu.optional).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean> : {},
      overrides: numRecord(fu.overrides),
      qty: qtyRecord(fu.qty, FURN_IDS, 50, true),
    },
    notes: typeof s.notes === 'string' ? s.notes.slice(0, 4000) : '',
  };
}

/* ---------- share link ---------- */

export function encodeState(state: AppState): string {
  return compressToEncodedURIComponent(JSON.stringify(state));
}

/** Caps against decompression bombs: real links are a few KB (the app warns above MAX_LINK). */
const MAX_ENCODED = 20_000;
const MAX_JSON = 200_000;

export function decodeState(encoded: string): AppState {
  if (encoded.length > MAX_ENCODED) throw new Error('bad-link');
  const json = decompressFromEncodedURIComponent(encoded);
  if (!json || json.length > MAX_JSON) throw new Error('bad-link');
  return sanitize(JSON.parse(json));
}

export function shareUrl(state: AppState, base: string): string {
  return `${base.split('#')[0]}#s=${encodeState(state)}`;
}

export function stateFromHash(hash: string): AppState | null {
  const m = /[#&]s=([^&]+)/.exec(hash);
  if (!m) return null;
  return decodeState(m[1]);
}

/* ---------- JSON file ---------- */

export interface ExportFile {
  app: typeof APP_ID;
  version: 1;
  exportedAt: string;
  dataDates: Record<string, string>;
  state: AppState;
}

export function toExportFile(state: AppState, dataDates: Record<string, string>): ExportFile {
  return { app: APP_ID, version: 1, exportedAt: new Date().toISOString(), dataDates, state };
}

export function fromExportText(text: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('bad-json');
  }
  if (isObj(parsed) && (parsed.app === APP_ID || OLD_APP_IDS.includes(String(parsed.app))) && isObj(parsed.state)) return sanitize(parsed.state);
  // also accept a bare state object
  return sanitize(parsed);
}
