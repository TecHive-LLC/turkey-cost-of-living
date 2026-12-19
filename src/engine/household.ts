import type { Member, RoomBucket } from './types';

export type AgeBand = 'infant' | 'preschool' | 'child' | 'preteen' | 'teen' | 'adult' | 'senior';

export function ageBand(age: number): AgeBand {
  if (age <= 2) return 'infant';
  if (age <= 5) return 'preschool';
  if (age <= 10) return 'child';
  if (age <= 14) return 'preteen';
  if (age <= 18) return 'teen';
  if (age <= 64) return 'adult';
  return 'senior';
}

/**
 * Food consumption relative to an adult man (= 1.0), approximating relative daily energy needs
 * (FAO/WHO/UNU 2004 human energy requirements, moderate activity). Model assumption, documented in README.
 */
const FOOD_FACTOR: Record<AgeBand, { m: number; f: number }> = {
  infant: { m: 0.35, f: 0.35 },
  preschool: { m: 0.55, f: 0.55 },
  child: { m: 0.7, f: 0.65 },
  preteen: { m: 0.9, f: 0.8 },
  teen: { m: 1.1, f: 0.85 },
  adult: { m: 1.0, f: 0.8 },
  senior: { m: 0.85, f: 0.7 },
};

export function foodFactor(m: Member): number {
  const f = FOOD_FACTOR[ageBand(m.age)][m.sex];
  return m.pregnant && m.sex === 'f' && m.age >= 14 ? f + 0.15 : f;
}

/** Adult-male equivalents for the food basket. */
export function adultEquivalents(members: Member[]): number {
  return members.reduce((s, m) => s + foodFactor(m), 0);
}

/** OECD-modified equivalence scale: 1 for the first person 14+, 0.5 for other 14+, 0.3 for under 14. */
export function oecdScale(members: Member[]): number {
  if (!members.length) return 0;
  const sorted = [...members].sort((a, b) => b.age - a.age);
  let first = true;
  let s = 0;
  for (const m of sorted) {
    if (m.age >= 14) {
      s += first ? 1 : 0.5;
      first = false;
    } else s += 0.3;
  }
  if (first) s += 0.7; // household with only children: first child counted as 1
  return Math.round(s * 100) / 100;
}

export const countIf = (members: Member[], fn: (m: Member) => boolean) => members.filter(fn).length;
export const adults = (members: Member[]) => countIf(members, (m) => m.age >= 19);
export const infants = (members: Member[]) => countIf(members, (m) => m.age <= 2);

/** Beds: the two oldest adults share a double bed; everyone else aged 3+ gets a single bed. */
export function beds(members: Member[]) {
  const doubleBeds = adults(members) >= 2 ? 1 : 0;
  const inDouble = doubleBeds ? 2 : 0;
  const singleBeds = Math.max(0, countIf(members, (m) => m.age >= 3) - inDouble);
  return { doubleBeds, singleBeds };
}

/**
 * Bedrooms: one for the couple / first adult, one per additional adult, and children (3+) two per room.
 * Infants sleep with parents. Capped at 4 (the "4+1 and larger" bucket).
 */
export function bedroomsNeeded(members: Member[]): number {
  if (!members.length) return 1;
  const a = adults(members);
  const extraAdults = Math.max(0, a - 2);
  const kids = countIf(members, (m) => m.age >= 3 && m.age <= 18);
  // a household without adults: kids share
  const base = a > 0 ? 1 : 0;
  const rooms = base + extraAdults + Math.ceil(kids / 2);
  return Math.min(4, Math.max(1, rooms));
}

export function roomsFor(members: Member[]): RoomBucket {
  const b = bedroomsNeeded(members);
  return b >= 4 ? '4+1+' : (`${b}+1` as RoomBucket);
}

export const schoolKids = (members: Member[]) => countIf(members, (m) => m.age >= 6 && m.age <= 18 && (m.school ?? 'state') !== 'none');
