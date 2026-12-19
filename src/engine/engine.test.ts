import { describe, expect, it } from 'vitest';
import { adultEquivalents, ageBand, beds, bedroomsNeeded, oecdScale, roomsFor } from './household';
import { computeBasket, monthlyQty, pickPrice } from './basket';
import { computeRent } from './rent';
import { computeBudget, UNSOURCED } from './budget';
import { computeFurniture } from './furniture';
import { convert, fromErApi, toTry } from './fx';
import { defaultState, newMember, encodeState, decodeState, sanitize, fromExportText, toExportFile, shareUrl, stateFromHash } from '../state/state';
import { DATA, SHARED } from '../data/fixture';
import { assemble, mergeUtilities } from '../data/assemble';
import type { AppState } from './types';

const family = (): AppState => defaultState(); // 2 adults (35m, 33f), kids 8m, 4f

describe('household', () => {
  it('assigns age bands', () => {
    expect([0, 2, 3, 5, 6, 10, 11, 14, 15, 18, 19, 64, 65].map(ageBand)).toEqual([
      'infant', 'infant', 'preschool', 'preschool', 'child', 'child', 'preteen', 'preteen', 'teen', 'teen', 'adult', 'adult', 'senior',
    ]);
  });
  it('computes adult-male equivalents for a family of four', () => {
    // 1.0 + 0.8 + 0.7 + 0.55
    expect(adultEquivalents(family().members)).toBeCloseTo(3.05, 5);
  });
  it('adds pregnancy needs only for women 14+', () => {
    const w = { ...newMember(30, 'f'), pregnant: true };
    const m = { ...newMember(30, 'm'), pregnant: true };
    expect(adultEquivalents([w])).toBeCloseTo(0.95, 5);
    expect(adultEquivalents([m])).toBeCloseTo(1.0, 5);
  });
  it('OECD scale: 1 + 0.5 + 0.3 + 0.3', () => {
    expect(oecdScale(family().members)).toBe(2.1);
    expect(oecdScale([newMember(40, 'f')])).toBe(1);
  });
  it('suggests rooms from household size', () => {
    expect(roomsFor([newMember(30, 'm')])).toBe('1+1');
    expect(roomsFor([newMember(30, 'm'), newMember(30, 'f')])).toBe('1+1');
    expect(roomsFor(family().members)).toBe('2+1'); // couple + 2 kids sharing
    const five = [...family().members, newMember(12, 'm')];
    expect(roomsFor(five)).toBe('3+1');
    const big = [...five, newMember(70, 'f'), newMember(16, 'f'), newMember(14, 'm')];
    expect(bedroomsNeeded(big)).toBe(4);
    expect(roomsFor(big)).toBe('4+1+');
  });
  it('infants sleep with parents (no extra bedroom, no single bed)', () => {
    const m = [newMember(30, 'm'), newMember(29, 'f'), newMember(1, 'f')];
    expect(roomsFor(m)).toBe('1+1');
    expect(beds(m)).toEqual({ doubleBeds: 1, singleBeds: 0 });
  });
});

describe('basket', () => {
  const s = family();
  it('scales quantities by basis', () => {
    const bread = DATA.basket.find((b) => b.id === 'bread')!;
    const water = DATA.basket.find((b) => b.id === 'water')!;
    const laundry = DATA.basket.find((b) => b.id === 'laundry')!;
    const diapers = DATA.basket.find((b) => b.id === 'diapers')!;
    expect(monthlyQty(bread, s.members)).toBeCloseTo(7.5 * 3.05, 5);
    expect(monthlyQty(water, s.members)).toBe(30 * 4);
    expect(monthlyQty(laundry, s.members)).toBe(2);
    expect(monthlyQty(diapers, s.members)).toBe(0);
    expect(monthlyQty(diapers, [...s.members, newMember(1, 'm')])).toBe(150);
  });
  it('uses chain prices when the chain sells the item, else market-wide', () => {
    const rp = {
      all: { min: 1, p25: 2, median: 3, p75: 4, max: 9, n: 10 },
      chains: { bim: { min: 1.5, p25: 2, median: 2.5, p75: 3, max: 3, n: 3 } },
    };
    expect(pickPrice(rp, 'bim')).toEqual({ range: { low: 1.5, mid: 2.5, high: 3 }, chainUsed: 'bim', n: 3 });
    expect(pickPrice(rp, 'migros').chainUsed).toBeNull();
    expect(pickPrice(rp, 'all').range).toEqual({ low: 2, mid: 3, high: 4 });
  });
  it('applies manual price overrides', () => {
    const st = family();
    st.food.overrides = { milk: 10 };
    const milk = computeBasket(st, DATA).find((l) => l.id === 'milk')!;
    expect(milk.source).toBe('override');
    expect(milk.cost.mid).toBeCloseTo(10 * 6 * 3.05, 5);
  });
  it('orders low <= mid <= high for every priced line', () => {
    for (const l of computeBasket(family(), DATA)) {
      expect(l.cost.low).toBeLessThanOrEqual(l.cost.mid + 1e-9);
      expect(l.cost.mid).toBeLessThanOrEqual(l.cost.high + 1e-9);
    }
  });
});

describe('rent', () => {
  it('uses district listings for Merkez 2+1', () => {
    const s = family();
    s.housing.district = 'Merkez';
    const r = computeRent(s, DATA);
    expect(r.rooms).toBe('2+1');
    expect(r.basis).toBe('district-listings');
    expect(r.monthly.low).toBeLessThanOrEqual(r.monthly.mid);
    expect(r.monthly.mid).toBeLessThanOrEqual(r.monthly.high);
  });
  it('honours manual rent and owner-occupied mode', () => {
    const s = family();
    s.housing.manualRent = 20000;
    const r = computeRent(s, DATA);
    expect(r.monthly).toEqual({ low: 20000, mid: 20000, high: 20000 });
    expect(r.upfront.deposit).toBe(40000);
    expect(r.upfront.agentFee).toBe(24000); // one month + 20% KDV
    s.housing.mode = 'own';
    const o = computeRent(s, DATA);
    expect(o.monthly.mid).toBe(0);
    expect(o.upfront.deposit + o.upfront.agentFee).toBe(0);
  });
  it('falls back gracefully for a district with few listings', () => {
    const s = family();
    s.housing.district = 'Gölyaka';
    const r = computeRent(s, DATA);
    expect(r.monthly.mid).toBeGreaterThan(0);
    expect(['province-listings-scaled', 'province-listings', 'per-m2']).toContain(r.basis);
  });
});

describe('furniture', () => {
  it('counts beds, chairs and optional items', () => {
    const s = family();
    const f = computeFurniture(s, DATA, '2+1');
    const q = Object.fromEntries(f.lines.map((l) => [l.id, l.qty]));
    expect(q.double_bed).toBe(1);
    expect(q.single_bed).toBe(2);
    expect(q.chair).toBe(4);
    expect(q.wardrobe).toBe(2);
    const dish = f.lines.find((l) => l.id === 'dishwasher')!;
    expect(dish.included).toBe(false);
    s.furniture.optional = { dishwasher: true };
    expect(computeFurniture(s, DATA, '2+1').lines.find((l) => l.id === 'dishwasher')!.included).toBe(true);
  });
});

describe('budget', () => {
  it('sums categories and flags unsourced ones until filled', () => {
    const s = family();
    const b = computeBudget(s, DATA);
    const sum = b.categories.reduce((a, c) => a + c.range.mid, 0);
    expect(b.monthly.mid).toBeCloseTo(sum, 5);
    expect(b.yearly.mid).toBeCloseTo(sum * 12, 5);
    expect(b.missing).toEqual(UNSOURCED);
    s.other = { clothing: 2000, personal: 500, leisure: 1000, restaurants: 1500, misc: 0 };
    const b2 = computeBudget(s, DATA);
    expect(b2.missing).toEqual([]);
    expect(b2.monthly.mid - b.monthly.mid).toBeCloseTo(5000, 5);
  });
  it('derives health from the cited TÜİK share ratio', () => {
    const b = computeBudget(family(), DATA);
    const food = b.categories.find((c) => c.key === 'food')!.range.mid;
    const health = b.categories.find((c) => c.key === 'health')!.range.mid;
    expect(health).toBeCloseTo((food * 2.2) / 17.3, 5);
  });
  it('spreads furniture over the chosen months and reports it upfront', () => {
    const s = family();
    const b = computeBudget(s, DATA);
    const fm = b.categories.find((c) => c.key === 'furniture')!.range.mid;
    expect(fm).toBeCloseTo(b.furniture.total.mid / 24, 5);
    expect(b.upfront.total).toBeCloseTo(b.upfront.deposit + b.upfront.agentFee + b.furniture.total.mid, 5);
    s.furniture.enabled = false;
    expect(computeBudget(s, DATA).categories.find((c) => c.key === 'furniture')!.range.mid).toBe(0);
  });
  it('charges school and childcare by age and choice', () => {
    const s = family();
    s.members[2].school = 'private';
    s.members[3].childcare = 'kres';
    s.education = { stateSchoolMonthly: 0, privateSchoolYearly: 120000, kresMonthly: 9000 };
    const b = computeBudget(s, DATA);
    expect(b.categories.find((c) => c.key === 'education')!.range.mid).toBe(10000);
    expect(b.categories.find((c) => c.key === 'childcare')!.range.mid).toBe(9000);
  });
  it('an empty household costs nothing but does not crash', () => {
    const s = family();
    s.members = [];
    s.housing.mode = 'own';
    s.housing.aidat = 0;
    expect(computeBudget(s, DATA).monthly.mid).toBe(0);
  });
});

describe('fx', () => {
  const rates = { TRY: 1, USD: 50, EUR: 55 };
  it('converts both ways', () => {
    expect(convert(5000, 'USD', rates)).toBe(100);
    expect(toTry(100, 'EUR', rates)).toBe(5500);
    expect(convert(123, 'TRY', rates)).toBe(123);
    expect(Number.isNaN(convert(1, 'XXX', rates))).toBe(true);
  });
  it('reads open.er-api (per-TRY) rates', () => {
    expect(fromErApi({ rates: { USD: 0.02 } }).USD).toBeCloseTo(50, 8);
  });
});

describe('state codec', () => {
  it('round-trips through a share link', () => {
    const s = family();
    s.title = 'Test – Düzce ailesi';
    s.food.overrides = { milk: 61.5 };
    const url = shareUrl(s, 'https://example.org/app/#old');
    expect(url.startsWith('https://example.org/app/#s=')).toBe(true);
    expect(stateFromHash(url.slice(url.indexOf('#')))).toEqual(sanitize(s));
    expect(decodeState(encodeState(s))).toEqual(sanitize(s));
  });
  it('round-trips through the JSON export file', () => {
    const s = family();
    const text = JSON.stringify(toExportFile(s, { food: 'x' }));
    expect(fromExportText(text)).toEqual(sanitize(s));
  });
  it('rejects garbage and cleans hostile values', () => {
    expect(() => fromExportText('not json')).toThrow();
    expect(() => sanitize({ v: 3 })).toThrow();
    expect(() => sanitize({ v: '2' })).toThrow();
    const dirty = sanitize({ v: 1, members: [{ age: -5, sex: 'x', name: 42 }], currency: '<script>', food: { overrides: { milk: -1, eggs: 'x', rice: 3 } } });
    expect(dirty.members[0]).toMatchObject({ age: 0, sex: 'm', name: '' });
    expect(dirty.currency).toBe('TRY');
    expect(dirty.food.overrides).toEqual({ rice: 3 });
  });
});

describe('review regressions', () => {
  it('uses the chosen furniture tier for the monthly line and the upfront cost', () => {
    const totals = (['budget', 'mid', 'premium'] as const).map((tier) => {
      const s = family();
      s.furniture.tier = tier;
      const b = computeBudget(s, DATA);
      const monthly = b.categories.find((c) => c.key === 'furniture')!.range;
      expect(monthly.low).toBe(monthly.high);
      expect(b.upfront.furniture).toBeCloseTo(b.furniture.chosen);
      expect(monthly.mid).toBeCloseTo(b.furniture.chosen / s.furniture.spreadMonths);
      return b.upfront.furniture;
    });
    expect(totals[0]).toBeLessThan(totals[1]);
    expect(totals[1]).toBeLessThan(totals[2]);
  });

  it('ignores prototype keys as a chain name', () => {
    const s = sanitize({ ...family(), food: { region: 'duzce', chain: 'constructor', overrides: {} } });
    const b = computeBudget(s, DATA);
    expect(Number.isFinite(b.monthly.mid)).toBe(true);
  });

  it('rejects negative and absurd numbers from untrusted state', () => {
    const s = sanitize({ ...family(), housing: { ...family().housing, aidat: -5000 }, transport: { ...family().transport, kmPerMonth: 1e308, passPrice: -1 } });
    expect(s.housing.aidat).toBeNull();
    expect(s.transport.kmPerMonth).toBe(family().transport.kmPerMonth);
    expect(s.transport.passPrice).toBeNull();
  });

  it('refuses oversized share links before decompressing', () => {
    expect(() => decodeState('A'.repeat(20_001))).toThrow();
  });
});

describe('v2: cities, second-hand tier, sellers', () => {
  it('migrates a v1 Düzce state and accepts v1 export files', () => {
    const v1 = { v: 1, lang: 'tr', currency: 'EUR', members: [{ age: 40, sex: 'f' }], food: { region: 'duzce', chain: 'bim', overrides: {} }, housing: { district: 'Merkez' }, furniture: { tier: 'premium' } };
    const s = sanitize(v1);
    expect(s).toMatchObject({ v: 2, city: 'duzce', lang: 'tr', currency: 'EUR', food: { region: 'city', chain: 'bim' }, furniture: { tier: 'premium', usedPct: 50, seller: 'all' } });
    expect(s.housing.district).toBe('Merkez');
    const file = JSON.stringify({ app: 'duzce-cost-of-living', version: 1, state: { ...v1, food: { region: 'national' } } });
    expect(fromExportText(file)).toMatchObject({ city: 'duzce', food: { region: 'national' } });
  });
  it('keeps a known city and rejects an unknown one', () => {
    expect(sanitize({ ...family(), city: 'istanbul' }).city).toBe('istanbul');
    expect(sanitize({ ...family(), city: '../../etc' }).city).toBe('duzce');
  });
  it('clamps the second-hand share to 10–90%', () => {
    expect(sanitize({ ...family(), furniture: { usedPct: 500 } }).furniture.usedPct).toBe(90);
    expect(sanitize({ ...family(), furniture: { usedPct: -1 } }).furniture.usedPct).toBe(50);
    expect(sanitize({ ...family(), furniture: { usedPct: 3 } }).furniture.usedPct).toBe(10);
  });
  it('prices second-hand as a share of standard, but keeps typed prices as they are', () => {
    const s = family();
    const mid = computeFurniture(s, DATA, '2+1').chosen;
    s.furniture.tier = 'used';
    s.furniture.usedPct = 40;
    expect(computeFurniture(s, DATA, '2+1').chosen).toBeCloseTo(mid * 0.4, 6);
    s.furniture.overrides.fridge = 10000;
    const r = computeFurniture(s, DATA, '2+1');
    const fridge = r.lines.find((l) => l.id === 'fridge')!;
    expect(fridge.source).toBe('override');
    const others = r.lines.filter((l) => l.id !== 'fridge').reduce((a, l) => a + l.cost.mid, 0);
    expect(r.chosen).toBeCloseTo(others * 0.4 + fridge.cost.mid, 6);
  });
  it('uses one seller when chosen and the pooled price otherwise', () => {
    const s = family();
    const items = DATA.furniture.items;
    const id = Object.keys(items).find((k) => Object.keys(items[k].sellers ?? {}).length > 1);
    if (!id) return; // furniture file without per-seller data: nothing to compare
    const seller = Object.keys(items[id].sellers)[0];
    s.furniture.seller = seller;
    const line = computeFurniture(s, DATA, '2+1').lines.find((l) => l.id === id)!;
    expect(line.source).toBe('seller');
    expect(line.unitPrice.mid).toBe(items[id].sellers[seller].mid);
    s.furniture.seller = 'nobody';
    expect(computeFurniture(s, DATA, '2+1').lines.find((l) => l.id === id)!.source).toBe('market');
  });
  it('city utilities override national ones; missing water and transit fall back and are flagged', () => {
    const nat = { items: { water_price_fallback: { value: 50, unit: 'TRY/m3', status: 'estimate', date: null, source: 'x', url: null }, mobile_plan: { value: 400, unit: 'TRY', status: 'estimate', date: null, source: 'y', url: null } } } as never;
    const u = mergeUtilities(nat, { items: { water_price: { value: null, unit: 'TRY/m3', status: 'not_found', date: null, source: null, url: null }, mobile_plan: { value: 300, unit: 'TRY', status: 'official', date: null, source: 'z', url: null } } } as never);
    expect(u.items.water_price).toMatchObject({ value: 50, fallback: true });
    expect(u.items.mobile_plan.value).toBe(300);
  });
  it('a city without its own data still produces a budget (national food, no rent)', () => {
    const d = assemble('bolu', SHARED, { food: null, rent: null, utilities: null });
    const s = { ...family(), city: 'bolu' };
    const b = computeBudget(s, d);
    expect(d.city.id).toBe('bolu');
    expect(b.basket.some((l) => l.source === 'other-region')).toBe(true);
    expect(b.rent.basis).toBe('none');
    expect(Number.isFinite(b.monthly.mid)).toBe(true);
  });
});

describe('review fixes', () => {
  it('flags private school and nursery that have no figure in this city, instead of silently counting 0', () => {
    const per = { food: null, rent: null, utilities: { items: { private_school_year: { value: null, unit: 'TRY', status: 'not_found', date: null, source: null, url: null }, kres_private: { value: null, unit: 'TRY', status: 'not_found', date: null, source: null, url: null } } } };
    const d = assemble('trabzon', SHARED, per as never);
    const s = { ...family(), city: 'trabzon' };
    expect(computeBudget(s, d).missing).not.toContain('education'); // state school: no figure needed
    s.members[2].school = 'private';
    s.members[3].childcare = 'kres';
    const m = computeBudget(s, d).missing;
    expect(m).toContain('education');
    expect(m).toContain('childcare');
    s.education.privateSchoolYearly = 300000; // the family's own figure clears the flag
    expect(computeBudget(s, d).missing).not.toContain('education');
  });
  it("shows a seller's own old-price flag when filtering by that seller", () => {
    const d = structuredClone(DATA);
    const id = Object.keys(d.furniture.items)[0];
    d.furniture.items[id].sellers = { ikea: { budget: 1, mid: 2, premium: 3, n: 1, url: 'https://x', examples: [], stale: true } };
    const s = family();
    s.furniture.seller = 'ikea';
    const line = computeFurniture(s, d, '2+1').lines.find((l) => l.id === id)!;
    expect(line).toMatchObject({ source: 'seller', stale: true });
  });
});

describe('quantities the user sets', () => {
  it('a food quantity replaces the household estimate and resets cleanly', () => {
    const s = family();
    const before = computeBasket(s, DATA).find((l) => l.id === 'bread')!;
    expect(before.qtySource).toBe('auto');
    s.food.qty.bread = before.autoQty * 2;
    const after = computeBasket(s, DATA).find((l) => l.id === 'bread')!;
    expect(after).toMatchObject({ qtySource: 'override', autoQty: before.autoQty, qty: before.autoQty * 2 });
    expect(after.cost.mid).toBeCloseTo(before.cost.mid * 2, 6);
    delete s.food.qty.bread;
    expect(computeBasket(s, DATA).find((l) => l.id === 'bread')!.qty).toBe(before.qty);
  });
  it('a furniture piece can be added where the household estimate is 0', () => {
    const s = family();
    const auto = computeFurniture(s, DATA, '2+1').lines.find((l) => l.id === 'crib')!;
    expect(auto.qty).toBe(0);
    const total0 = computeFurniture(s, DATA, '2+1').chosen;
    s.furniture.qty.crib = 1;
    const r = computeFurniture(s, DATA, '2+1');
    const crib = r.lines.find((l) => l.id === 'crib')!;
    expect(crib).toMatchObject({ qty: 1, autoQty: 0, qtySource: 'override' });
    expect(r.chosen).toBeCloseTo(total0 + crib.unitPrice.mid, 6);
  });
  it('sanitize keeps only known items and caps quantities', () => {
    const s = sanitize({ v: 2, food: { qty: { bread: 5000, nope: 3, milk: -1, eggs: 12.345 } }, furniture: { qty: { sofa: 2.6, bad: 1, fridge: 99 } } });
    expect(s.food.qty).toEqual({ bread: 1000, eggs: 12.35 });
    expect(s.furniture.qty).toEqual({ sofa: 3, fridge: 50 });
    expect(sanitize({ v: 1 }).food.qty).toEqual({});
  });
});
