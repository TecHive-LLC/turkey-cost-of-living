// Shapes of the JSON files in /data and /config (as written by scripts/fetch/*).
export interface Stats {
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  n: number;
}

export interface Names {
  en: string;
  tr: string;
  ar: string;
}

export interface BasketItem {
  id: string;
  group: string;
  unit: 'kg' | 'l' | 'pcs';
  qty: number;
  basis: 'ame' | 'person' | 'household' | 'infant';
  names: Names;
  note?: Names;
}

export interface RegionPrices {
  all: Stats;
  chains: Record<string, Stats & { example?: { title: string; store: string; packPrice: number } }>;
  fetched_at?: string;
  stale?: boolean;
}

export interface FoodPrices {
  source: { name: string; url: string };
  fetched_at: string;
  regions: Record<string, { label: string; stores?: Record<string, number>; stale?: boolean }>;
  items: Record<string, { unit: string; duzce?: RegionPrices; national?: RegionPrices }>;
}

export interface RentGroup {
  n: number;
  rent: Stats | null;
  perM2: Stats | null;
  rooms: Record<string, { n: number; rent: Stats; m2: Stats | null }>;
}

export interface RentData {
  source: { name: string; url: string };
  fetched_at: string;
  listings: number;
  headline_m2: Record<string, number>;
  province: RentGroup;
  districts: Record<string, RentGroup>;
}

export interface CitedValue {
  value: number;
  unit: string;
  date: string;
  status: 'official' | 'estimate' | 'not_found';
  source: string;
  url: string;
  note?: string;
  household?: number;
}

export interface UtilitiesData {
  updated: string;
  items: Record<string, CitedValue>;
}

export interface BenchmarksData {
  updated: string;
  items: Record<string, CitedValue>;
  shares?: { year: string; source: string; url: string; status: string; groups: Record<string, number> };
  numbeo_items: {
    date_turkey: string;
    date_duzce: string;
    url_turkey: string;
    url_duzce: string;
    note_duzce: string;
    rows: { key: string; turkey: number | null; duzce: number | null }[];
  };
}

export interface FurnitureItem {
  id: string;
  group: string;
  qty: 'one' | 'double_beds' | 'single_beds' | 'infants' | 'bedrooms' | 'persons' | 'school_kids' | 'living_extra';
  optional?: boolean;
  names: Names;
  source: { site: string; path: string };
}

export interface FurniturePrice {
  budget: number;
  mid: number;
  premium: number;
  n: number;
  unfiltered?: boolean;
  stale?: boolean;
  source: string;
  url: string;
  fetched_at: string;
  examples?: Record<string, { name: string; url: string; price: number }>;
}

export interface FurniturePrices {
  fetched_at: string;
  sources: { name: string; url: string }[];
  items: Record<string, FurniturePrice>;
}

export interface FxData {
  base: 'TRY';
  fetched_at: string;
  sources: { name: string; url: string; date: string | null }[];
  rates: Record<string, number>; // TRY per 1 unit
}

export interface AppData {
  basket: BasketItem[];
  food: FoodPrices;
  rent: RentData;
  utilities: UtilitiesData;
  benchmarks: BenchmarksData;
  furnitureItems: FurnitureItem[];
  furniture: FurniturePrices;
  fx: FxData;
}
