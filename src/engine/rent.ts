import type { AppState, Range, RoomBucket } from './types';
import type { AppData, RentGroup } from './data-types';
import { roomsFor } from './household';

export const DEFAULT_M2: Record<RoomBucket, number> = { '1+0': 45, '1+1': 65, '2+1': 100, '3+1': 130, '4+1+': 170 };
const MIN_LISTINGS = 5;

export interface RentResult {
  rooms: RoomBucket;
  m2: number;
  monthly: Range; // rent only
  aidat: number;
  basis: 'district-listings' | 'province-listings-scaled' | 'province-listings' | 'per-m2' | 'manual' | 'own' | 'none';
  n: number;
  district: string;
  upfront: { deposit: number; agentFee: number };
  nextYear: number; // projected mid rent after the annual increase
  increasePct: number;
}

function fromRooms(g: RentGroup | undefined, rooms: RoomBucket) {
  const r = g?.rooms?.[rooms];
  return r && r.n >= MIN_LISTINGS ? r : null;
}

export function computeRent(state: AppState, data: AppData): RentResult {
  const h = state.housing;
  const rooms: RoomBucket = h.rooms === 'auto' ? roomsFor(state.members) : h.rooms;
  const aidat = h.aidat ?? data.utilities.items.aidat?.value ?? 0; // no published figure in most cities → 0 until entered
  const increasePct = h.increasePct ?? data.benchmarks.items.cpi_annual?.value ?? 0;
  const district = h.district;
  const rd = data.rent;
  const dg = district !== 'all' ? rd.districts[district] : undefined;

  let monthly: Range = { low: 0, mid: 0, high: 0 };
  let basis: RentResult['basis'] = 'none';
  let n = 0;
  let m2 = DEFAULT_M2[rooms];

  const own = fromRooms(dg, rooms);
  const prov = fromRooms(rd.province, rooms);
  if (own) {
    monthly = { low: own.rent.p25, mid: own.rent.median, high: own.rent.p75 };
    basis = 'district-listings';
    n = own.n;
    m2 = own.m2?.median ?? m2;
  } else if (prov) {
    // scale province figures by the district's price level per m² when the district has a few listings
    const k = dg?.perM2?.median && rd.province.perM2?.median && dg.n >= 3 ? dg.perM2.median / rd.province.perM2.median : 1;
    monthly = { low: prov.rent.p25 * k, mid: prov.rent.median * k, high: prov.rent.p75 * k };
    basis = k === 1 ? 'province-listings' : 'province-listings-scaled';
    n = prov.n;
    m2 = prov.m2?.median ?? m2;
  } else {
    const perM2 = dg?.perM2 ?? rd.province.perM2;
    if (perM2) {
      monthly = { low: perM2.p25 * m2, mid: perM2.median * m2, high: perM2.p75 * m2 };
      basis = 'per-m2';
      n = perM2.n;
    }
  }

  if (h.mode === 'own') {
    monthly = { low: 0, mid: 0, high: 0 };
    basis = 'own';
  } else if (h.manualRent != null && h.manualRent > 0) {
    monthly = { low: h.manualRent, mid: h.manualRent, high: h.manualRent };
    basis = 'manual';
  }

  const round = (x: number) => Math.round(x);
  monthly = { low: round(monthly.low), mid: round(monthly.mid), high: round(monthly.high) };
  const rentMode = h.mode === 'rent';
  return {
    rooms,
    m2: Math.round(m2),
    monthly,
    aidat,
    basis,
    n,
    district,
    upfront: {
      deposit: rentMode ? monthly.mid * h.depositMonths : 0,
      agentFee: rentMode && h.agentFee ? Math.round(monthly.mid * 1.2) : 0,
    },
    nextYear: Math.round(monthly.mid * (1 + increasePct / 100)),
    increasePct,
  };
}

export function districts(data: AppData): { name: string; n: number }[] {
  return Object.entries(data.rent.districts)
    .map(([name, g]) => ({ name, n: g.n }))
    .sort((a, b) => b.n - a.n);
}
