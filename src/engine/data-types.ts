// Shapes of the JSON files in public/data and config (as written by scripts/fetch/*).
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

/** public/data/food/<city>.json and food/national.json */
export interface FoodFile {
  source: { name: string; url: string };
  city: string;
  label: string;
  fetched_at: string;
  stores?: Record<string, number>;
  items: Record<string, RegionPrices & { unit: string }>;
}

export interface City {
  id: string;
  names: Names;
  points: { lat: number; lon: number; km: number }[];
  emlakjet: string;
  rentPages: number;
  marketPages: number;
  numbeo: string;
  plate: number;
}

export interface RentGroup {
  n: number;
  rent: Stats | null;
  perM2: Stats | null;
  rooms: Record<string, { n: number; rent: Stats; m2: Stats | null }>;
}

export interface RentData {
  source: { name: string; url: string };
  city?: string;
  fetched_at: string;
  listings: number;
  headline_m2: Record<string, number>;
  province: RentGroup;
  districts: Record<string, RentGroup>;
}

export interface CitedValue {
  value: number | null;
  unit: string;
  date: string | null;
  status: 'official' | 'estimate' | 'not_found';
  source: string | null;
  url: string | null;
  /** true when the city had no own figure and a national fallback was used */
  fallback?: boolean;
  note?: string;
  household?: number;
}

export interface UtilitiesData {
  updated?: string;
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
  /** Turkish search phrase for seller and second-hand search links */
  query: string;
  /** furniture (has a second-hand market) or appliance/kitchen */
  used?: boolean;
  sources: Record<string, unknown>;
}

export interface ProductRef {
  name: string;
  url: string;
  price: number;
}

export interface SellerTier {
  budget: number;
  mid: number;
  premium: number;
  n: number;
  url: string;
  examples: ProductRef[];
  unfiltered?: boolean;
  stale?: boolean;
}

export interface FurniturePrice {
  budget: number;
  mid: number;
  premium: number;
  n: number;
  sellers: Record<string, SellerTier>;
  stale?: boolean;
  fetched_at: string;
}

export interface FurniturePrices {
  fetched_at: string;
  sellers: Record<string, { name: string; url: string }>;
  items: Record<string, FurniturePrice>;
}

export interface FxData {
  base: 'TRY';
  fetched_at: string;
  sources: { name: string; url: string; date: string | null }[];
  rates: Record<string, number>; // TRY per 1 unit
}

export interface AppData {
  cities: City[];
  city: City;
  basket: BasketItem[];
  food: { city: FoodFile; national: FoodFile };
  rent: RentData;
  utilities: UtilitiesData;
  benchmarks: BenchmarksData;
  furnitureItems: FurnitureItem[];
  furniture: FurniturePrices;
  fx: FxData;
}
