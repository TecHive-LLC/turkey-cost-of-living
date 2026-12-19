import type { AppState, Range, RoomBucket } from './types';
import type { AppData, FurnitureItem } from './data-types';
import { beds, infants, schoolKids } from './household';

export interface FurnitureLine {
  id: string;
  group: string;
  qty: number; // pieces used: the user's, or the household estimate
  autoQty: number; // household estimate
  qtySource: 'auto' | 'override';
  unitPrice: Range; // budget / mid / premium mapped to low / mid / high
  cost: Range;
  included: boolean;
  source: 'market' | 'seller' | 'override' | 'missing';
  stale: boolean;
}

export interface FurnitureResult {
  lines: FurnitureLine[];
  total: Range; // all included lines, at each tier
  chosen: number; // total at the selected tier
}

const BEDROOMS: Record<RoomBucket, number> = { '1+0': 1, '1+1': 1, '2+1': 2, '3+1': 3, '4+1+': 4 };

export function furnitureQty(item: FurnitureItem, state: AppState, rooms: RoomBucket): number {
  const m = state.members;
  const b = beds(m);
  switch (item.qty) {
    case 'one':
      return m.length ? 1 : 0;
    case 'double_beds':
      return b.doubleBeds;
    case 'single_beds':
      return b.singleBeds;
    case 'infants':
      return infants(m);
    case 'bedrooms':
      return m.length ? BEDROOMS[rooms] : 0;
    case 'persons':
      return m.length;
    case 'school_kids':
      return schoolKids(m);
    case 'living_extra':
      return m.length >= 5 ? 1 : 0;
  }
}

/**
 * A line's cost at the chosen tier. 'used': second-hand prices cannot be collected (the sites block bots),
 * so they are a share of the new standard price. A price the user typed is taken as it is.
 */
export function chosenCost(l: Pick<FurnitureLine, 'cost' | 'source'>, tier: AppState['furniture']['tier'], usedPct: number): number {
  if (tier === 'budget') return l.cost.low;
  if (tier === 'premium') return l.cost.high;
  if (tier === 'used' && l.source !== 'override') return (l.cost.mid * usedPct) / 100;
  return l.cost.mid;
}

export function computeFurniture(state: AppState, data: AppData, rooms: RoomBucket): FurnitureResult {
  const f = state.furniture;
  const lines = data.furnitureItems.map((item) => {
    const autoQty = furnitureQty(item, state, rooms);
    const set = f.qty && Object.hasOwn(f.qty, item.id) ? f.qty[item.id] : undefined;
    const qty = set ?? autoQty;
    const p = data.furniture.items[item.id];
    let unitPrice: Range = { low: 0, mid: 0, high: 0 };
    let source: FurnitureLine['source'] = 'missing';
    if (f.overrides[item.id] != null) {
      const v = f.overrides[item.id];
      unitPrice = { low: v, mid: v, high: v };
      source = 'override';
    } else if (p) {
      // One seller chosen and it sells this item: its own tiers; otherwise all sellers pooled.
      const s = f.seller !== 'all' && p.sellers && Object.hasOwn(p.sellers, f.seller) ? p.sellers[f.seller] : null;
      const t = s ?? p;
      unitPrice = { low: t.budget, mid: t.mid, high: t.premium };
      source = s ? 'seller' : 'market';
    }
    const included = !item.optional || !!f.optional[item.id];
    const k = included ? qty : 0;
    return {
      id: item.id,
      group: item.group,
      qty,
      autoQty,
      qtySource: set == null ? ('auto' as const) : ('override' as const),
      unitPrice,
      cost: { low: unitPrice.low * k, mid: unitPrice.mid * k, high: unitPrice.high * k },
      included,
      source,
      stale: source === 'seller' ? !!p?.sellers?.[f.seller]?.stale : !!p?.stale,
    };
  });
  const total = lines.reduce((a, l) => ({ low: a.low + l.cost.low, mid: a.mid + l.cost.mid, high: a.high + l.cost.high }), { low: 0, mid: 0, high: 0 });
  const chosen = lines.reduce((sum, l) => sum + chosenCost(l, f.tier, f.usedPct), 0);
  return { lines, total, chosen };
}
