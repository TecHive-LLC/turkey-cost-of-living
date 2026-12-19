import type { AppState, Member, Range } from './types';
import type { AppData, BasketItem, RegionPrices } from './data-types';
import { adultEquivalents, infants } from './household';

export interface BasketLine {
  id: string;
  group: string;
  unit: string;
  qty: number; // monthly quantity used: the user's, or the household estimate
  autoQty: number; // household estimate
  qtySource: 'auto' | 'override';
  unitPrice: Range;
  cost: Range;
  source: 'market' | 'other-region' | 'override' | 'missing';
  chainUsed: string | null; // chain whose prices were used, or null for market-wide
  stale: boolean;
  n: number;
}

export function monthlyQty(item: BasketItem, members: Member[]): number {
  switch (item.basis) {
    case 'ame':
      return item.qty * adultEquivalents(members);
    case 'person':
      return item.qty * members.length;
    case 'household':
      return members.length ? item.qty : 0;
    case 'infant':
      return item.qty * infants(members);
  }
}

/** Pick low/mid/high unit prices for one item. Chain-specific when that chain sells it, else market-wide. */
export function pickPrice(rp: RegionPrices, chain: string): { range: Range; chainUsed: string | null; n: number } {
  const c = chain !== 'all' && rp.chains && Object.hasOwn(rp.chains, chain) ? rp.chains[chain] : undefined;
  if (c) return { range: { low: c.min, mid: c.median, high: c.p75 }, chainUsed: chain, n: c.n };
  return { range: { low: rp.all.p25, mid: rp.all.median, high: rp.all.p75 }, chainUsed: null, n: rp.all.n };
}

const mul = (r: Range, k: number): Range => ({ low: r.low * k, mid: r.mid * k, high: r.high * k });

export function computeBasket(state: AppState, data: AppData): BasketLine[] {
  const { region, chain, overrides } = state.food;
  const qtys = state.food.qty ?? {};
  const other = region === 'city' ? 'national' : 'city';
  return data.basket.map((item) => {
    const autoQty = monthlyQty(item, state.members);
    const set = Object.hasOwn(qtys, item.id) ? qtys[item.id] : undefined;
    const qty = set ?? autoQty;
    const own = data.food[region].items[item.id];
    const fallback = data.food[other].items[item.id];
    let unitPrice: Range = { low: 0, mid: 0, high: 0 };
    let source: BasketLine['source'] = 'missing';
    let chainUsed: string | null = null;
    let stale = false;
    let n = 0;
    if (overrides[item.id] != null && overrides[item.id] >= 0) {
      const v = overrides[item.id];
      unitPrice = { low: v, mid: v, high: v };
      source = 'override';
    } else {
      const rp = own ?? fallback;
      if (rp?.all) {
        const p = pickPrice(rp, chain);
        unitPrice = p.range;
        chainUsed = p.chainUsed;
        n = p.n;
        stale = !!rp.stale;
        source = own ? 'market' : 'other-region';
      }
    }
    return { id: item.id, group: item.group, unit: item.unit, qty, autoQty, qtySource: set == null ? 'auto' : 'override', unitPrice, cost: mul(unitPrice, qty), source, chainUsed, stale, n };
  });
}

export function sumRanges(ranges: Range[]): Range {
  return ranges.reduce((a, r) => ({ low: a.low + r.low, mid: a.mid + r.mid, high: a.high + r.high }), { low: 0, mid: 0, high: 0 });
}

/** Chains present in the selected region's price data (for the chain selector). */
export function availableChains(data: AppData, region: 'city' | 'national'): { chain: string; items: number }[] {
  const count: Record<string, number> = {};
  for (const rp of Object.values(data.food[region].items)) {
    for (const c of Object.keys(rp?.chains ?? {})) count[c] = (count[c] || 0) + 1;
  }
  return Object.entries(count)
    .map(([chain, items]) => ({ chain, items }))
    .sort((a, b) => b.items - a.items);
}
