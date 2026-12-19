export type Lang = 'en' | 'tr' | 'ar';
export type Sex = 'm' | 'f';
export type School = 'none' | 'state' | 'private';
export type Childcare = 'none' | 'kres';
export type Region = 'city' | 'national';
export type Tier = 'budget' | 'mid' | 'premium' | 'used';
export type RoomBucket = '1+0' | '1+1' | '2+1' | '3+1' | '4+1+';

export interface Member {
  id: string;
  name: string;
  age: number;
  sex: Sex;
  pregnant?: boolean;
  school?: School; // ages 6–18
  childcare?: Childcare; // ages 0–5
  commute?: boolean; // uses public transport regularly
}

export interface AppState {
  v: 2;
  title: string;
  city: string; // id from config/cities.json
  lang: Lang;
  currency: string; // display currency, TRY base
  members: Member[];
  food: {
    region: Region;
    chain: string; // 'all' or a chain id (bim, a101, sok, migros, carrefour, hakmar, tarim_kredi)
    overrides: Record<string, number>; // itemId -> TRY per unit
    qty: Record<string, number>; // itemId -> monthly quantity the user set (replaces the household estimate)
  };
  housing: {
    mode: 'rent' | 'own';
    district: string; // 'all' = whole province
    rooms: 'auto' | RoomBucket;
    manualRent: number | null;
    aidat: number | null; // null = default
    depositMonths: number;
    agentFee: boolean;
    increasePct: number | null; // null = CPI
  };
  utilities: {
    heating: 'gas' | 'none';
    overrides: Partial<Record<'electricity' | 'gas' | 'water' | 'internet' | 'mobile', number>>;
  };
  transport: {
    car: boolean;
    kmPerMonth: number;
    litresPer100km: number;
    carFixedMonthly: number; // insurance, tax, maintenance
    passPrice: number | null; // null = default
  };
  education: {
    stateSchoolMonthly: number; // incidental costs per state-school child
    privateSchoolYearly: number | null;
    kresMonthly: number | null;
  };
  other: Partial<Record<OtherKey, number>>; // monthly TRY overrides
  furniture: {
    enabled: boolean;
    tier: Tier;
    usedPct: number; // 'used' tier = mid price × usedPct / 100 (assumption, user-adjustable)
    seller: string; // 'all' = pooled across sellers, or one seller id
    spreadMonths: number; // 0 = show as one-off only
    optional: Record<string, boolean>; // optional items switched on
    overrides: Record<string, number>; // unit price overrides
    qty: Record<string, number>; // itemId -> number of pieces the user set
  };
  notes: string;
}

export type OtherKey = 'clothing' | 'health' | 'personal' | 'leisure' | 'restaurants' | 'misc';

export interface Range {
  low: number;
  mid: number;
  high: number;
}

export type CategoryKey =
  | 'food'
  | 'hygiene'
  | 'housing'
  | 'utilities'
  | 'communication'
  | 'transport'
  | 'education'
  | 'childcare'
  | OtherKey
  | 'furniture';

export interface Category {
  key: CategoryKey;
  range: Range;
  note?: string;
}
