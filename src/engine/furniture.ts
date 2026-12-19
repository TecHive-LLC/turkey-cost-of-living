import type { AppState, Range, RoomBucket } from './types';
import type { AppData, FurnitureItem } from './data-types';
import { beds, infants, schoolKids } from './household';

export interface FurnitureLine {
  id: string;
  group: string;
  qty: number;
  unitPrice: Range; // budget / mid / premium mapped to low / mid / high
  cost: Range;
  included: boolean;
  source: 'market' | 'override' | 'missing';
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

export function computeFurniture(state: AppState, data: AppData, rooms: RoomBucket): FurnitureResult {
  const f = state.furniture;
  const lines = data.furnitureItems.map((item) => {
    const qty = furnitureQty(item, state, rooms);
    const p = data.furniture.items[item.id];
    let unitPrice: Range = { low: 0, mid: 0, high: 0 };
    let source: FurnitureLine['source'] = 'missing';
    if (f.overrides[item.id] != null) {
      const v = f.overrides[item.id];
      unitPrice = { low: v, mid: v, high: v };
      source = 'override';
    } else if (p) {
      unitPrice = { low: p.budget, mid: p.mid, high: p.premium };
      source = 'market';
    }
    const included = !item.optional || !!f.optional[item.id];
    const k = included ? qty : 0;
    return {
      id: item.id,
      group: item.group,
      qty,
      unitPrice,
      cost: { low: unitPrice.low * k, mid: unitPrice.mid * k, high: unitPrice.high * k },
      included,
      source,
      stale: !!p?.stale,
    };
  });
  const total = lines.reduce((a, l) => ({ low: a.low + l.cost.low, mid: a.mid + l.cost.mid, high: a.high + l.cost.high }), { low: 0, mid: 0, high: 0 });
  const chosen = f.tier === 'budget' ? total.low : f.tier === 'premium' ? total.high : total.mid;
  return { lines, total, chosen };
}
