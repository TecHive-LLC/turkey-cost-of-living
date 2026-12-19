import type { AppState, Category, OtherKey, Range } from './types';
import type { AppData } from './data-types';
import { computeBasket, sumRanges, type BasketLine } from './basket';
import { computeRent, type RentResult } from './rent';
import { computeFurniture, type FurnitureResult } from './furniture';
import { countIf, oecdScale, schoolKids } from './household';

const flat = (v: number): Range => ({ low: v, mid: v, high: v });
const scale = (r: Range, k: Range): Range => ({ low: r.low * k.low, mid: r.mid * k.mid, high: r.high * k.high });
/** Consumption uncertainty for metered utilities (low/high use vs typical). */
const USE: Range = { low: 0.85, mid: 1, high: 1.25 };

/** Categories with no cited default: user must enter them; the total states it excludes them until then. */
export const UNSOURCED: OtherKey[] = ['clothing', 'personal', 'leisure', 'restaurants', 'misc'];

export interface UtilityBreakdown {
  electricity: Range;
  gas: Range;
  water: Range;
  kwh: number;
  gasM3: number;
  waterM3: number;
}

/** A curated value, or 0 when the source has none (the UI flags those). */
export const val = (data: AppData, key: string): number => data.utilities.items[key]?.value ?? 0;

export function computeUtilities(state: AppState, data: AppData, m2: number): UtilityBreakdown {
  const u = data.utilities.items;
  const v = (k: string) => val(data, k);
  const o = state.utilities.overrides;
  const persons = state.members.length;
  // Model assumptions (documented in README): 60 kWh base + 45 kWh/person; gas ≈ 10 m³ per m² per year
  // for apartment heating + hot water + cooking; water ≈ 4 m³ per person per month.
  const kwh = persons ? 60 + 45 * persons : 0;
  const lim = u.electricity_low_limit_kwh?.value ?? 240;
  const elecCost = (k: number) => Math.min(k, lim) * v('electricity_low') + Math.max(0, k - lim) * v('electricity_high');
  const electricity = o.electricity != null ? flat(o.electricity) : { low: elecCost(kwh * USE.low), mid: elecCost(kwh), high: elecCost(kwh * USE.high) };
  const gasM3 = state.utilities.heating === 'gas' && persons ? (m2 * 10) / 12 : 0;
  const gas = o.gas != null ? flat(o.gas) : scale(flat(gasM3 * v('gas_price')), USE);
  const waterM3 = 4 * persons;
  const water = o.water != null ? flat(o.water) : scale(flat(waterM3 * v('water_price')), USE);
  return { electricity, gas, water, kwh, gasM3: Math.round(gasM3), waterM3 };
}

export interface BudgetResult {
  categories: Category[];
  monthly: Range;
  yearly: Range;
  perPerson: Range;
  oecd: number;
  upfront: { deposit: number; agentFee: number; furniture: number; total: number };
  basket: BasketLine[];
  rent: RentResult;
  utilities: UtilityBreakdown;
  furniture: FurnitureResult;
  missing: Category['key'][]; // categories counted as 0 because no source and no figure from the user
}

export function computeBudget(state: AppState, data: AppData): BudgetResult {
  const m = state.members;
  const basket = computeBasket(state, data);
  const food = sumRanges(basket.filter((l) => l.group !== 'hygiene' && l.group !== 'baby').map((l) => l.cost));
  const hygiene = sumRanges(basket.filter((l) => l.group === 'hygiene' || l.group === 'baby').map((l) => l.cost));

  const rent = computeRent(state, data);
  const housing: Range = { low: rent.monthly.low + rent.aidat, mid: rent.monthly.mid + rent.aidat, high: rent.monthly.high + rent.aidat };

  const util = computeUtilities(state, data, rent.m2);
  const utilities = sumRanges([util.electricity, util.gas, util.water]);

  const v = (k: string) => val(data, k);
  const o = state.utilities.overrides;
  const phones = countIf(m, (x) => x.age >= 12);
  const internet = m.length ? (o.internet ?? v('internet_home')) : 0;
  const mobile = o.mobile ?? phones * v('mobile_plan');
  const communication = flat(internet + mobile);

  const t = state.transport;
  const pass = t.passPrice ?? v('transit_pass');
  // Students (6–18) commuting pay roughly half fare – model assumption.
  const passes = m.reduce((s, x) => s + (x.commute ? (x.age >= 6 && x.age <= 18 ? 0.5 : x.age >= 19 ? 1 : 0) : 0), 0);
  const car = t.car ? (t.kmPerMonth * t.litresPer100km * v('fuel_gasoline')) / 100 + t.carFixedMonthly : 0;
  const transport = flat(passes * pass + car);

  const e = state.education;
  const privateYearly = e.privateSchoolYearly ?? v('private_school_year');
  const schoolCost = m.reduce((s, x) => {
    if (x.age < 6 || x.age > 18) return s;
    const sc = x.school ?? 'state';
    return s + (sc === 'private' ? privateYearly / 12 : sc === 'state' ? e.stateSchoolMonthly : 0);
  }, 0);
  const education = flat(schoolCost);
  const kres = e.kresMonthly ?? v('kres_private');
  const childcare = flat(m.reduce((s, x) => s + (x.age <= 5 && x.childcare === 'kres' ? kres : 0), 0));

  // Health: TÜİK 2025 share health/food = 2.2/17.3, applied to this household's food bill (cited ratio).
  const sh = data.benchmarks.shares?.groups;
  const healthRatio = sh?.health && sh?.food ? sh.health / sh.food : 0;
  const other = state.other;
  const health = other.health != null ? flat(other.health) : { low: food.low * healthRatio, mid: food.mid * healthRatio, high: food.high * healthRatio };

  const furniture = computeFurniture(state, data, rent.rooms);
  const furnitureMonthly = state.furniture.enabled && state.furniture.spreadMonths > 0 ? flat(furniture.chosen / state.furniture.spreadMonths) : flat(0);

  const categories: Category[] = [
    { key: 'food', range: food },
    { key: 'hygiene', range: hygiene },
    { key: 'housing', range: housing },
    { key: 'utilities', range: utilities },
    { key: 'communication', range: communication },
    { key: 'transport', range: transport },
    { key: 'education', range: education },
    { key: 'childcare', range: childcare },
    { key: 'health', range: health },
    ...UNSOURCED.map((k) => ({ key: k, range: flat(other[k] ?? 0), note: other[k] == null ? 'unsourced' : undefined })),
    { key: 'furniture', range: furnitureMonthly },
  ];
  const monthly = sumRanges(categories.map((c) => c.range));
  const people = Math.max(1, m.length);
  const upfrontFurniture = state.furniture.enabled ? furniture.chosen : 0;
  return {
    categories,
    monthly,
    yearly: scale(monthly, flat(12)),
    perPerson: scale(monthly, flat(1 / people)),
    oecd: oecdScale(m),
    upfront: {
      deposit: rent.upfront.deposit,
      agentFee: rent.upfront.agentFee,
      furniture: upfrontFurniture,
      total: rent.upfront.deposit + rent.upfront.agentFee + upfrontFurniture,
    },
    basket,
    rent,
    utilities: util,
    furniture,
    missing: [
      ...UNSOURCED.filter((k) => other[k] == null),
      // Used by the household, no figure for this city, nothing typed in: counted as 0, so say so.
      ...(m.some((x) => x.age >= 6 && x.age <= 18 && x.school === 'private') && e.privateSchoolYearly == null && data.utilities.items.private_school_year?.value == null ? (['education'] as const) : []),
      ...(m.some((x) => x.age <= 5 && x.childcare === 'kres') && e.kresMonthly == null && data.utilities.items.kres_private?.value == null ? (['childcare'] as const) : []),
      ...(passes > 0 && t.passPrice == null && data.utilities.items.transit_pass?.value == null ? (['transport'] as const) : []),
      ...(m.length && o.internet == null && data.utilities.items.internet_home?.value == null ? (['communication'] as const) : []),
    ],
  };
}

export { schoolKids };
