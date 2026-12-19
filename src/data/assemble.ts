import basket from '../../config/basket.json';
import furnitureCfg from '../../config/furniture.json';
import citiesCfg from '../../config/cities.json';
import type { AppData, BenchmarksData, City, CitedValue, FoodFile, FurniturePrices, FxData, RentData, UtilitiesData } from '../engine/data-types';

/** Config is small and bundled; prices and listings are fetched at runtime per city. */
export const CITIES = citiesCfg.cities as City[];
export const BASKET = basket.items as AppData['basket'];
export const FURNITURE_ITEMS = furnitureCfg.items as unknown as AppData['furnitureItems'];
export const DEFAULT_CITY = 'duzce';
type LinkMap = Record<string, { name: string; url: string }>;
/** Search URL templates per seller, so users can check prices themselves. */
export const SELLER_LINKS = (furnitureCfg as unknown as { links: LinkMap }).links;
export const USED_LINKS = (furnitureCfg as unknown as { usedLinks: LinkMap }).usedLinks;
export const cityById = (id: string) => CITIES.find((c) => c.id === id);

export interface Shared {
  benchmarks: BenchmarksData;
  furniture: FurniturePrices;
  fx: FxData;
  nationalFood: FoodFile;
  nationalUtilities: UtilitiesData;
}
export interface PerCity {
  food: FoodFile | null;
  rent: RentData | null;
  utilities: UtilitiesData | null;
}

const EMPTY_FOOD = (city: string): FoodFile => ({ source: { name: '', url: '' }, city, label: city, fetched_at: '', items: {} });
const EMPTY_RENT: RentData = { source: { name: '', url: '' }, fetched_at: '', listings: 0, headline_m2: {}, province: { n: 0, rent: null, perM2: null, rooms: {} }, districts: {} };

/**
 * City utilities override national ones. Where a city has no figure of its own (status not_found),
 * the national fallback is used and flagged, so the UI can say so.
 */
export function mergeUtilities(national: UtilitiesData, city: UtilitiesData | null): UtilitiesData {
  const items: Record<string, CitedValue> = { ...national.items };
  for (const [k, v] of Object.entries(city?.items ?? {})) if (v.value != null) items[k] = v;
  for (const k of ['water_price', 'transit_pass']) {
    const fb = national.items[`${k}_fallback`];
    if ((items[k]?.value == null) && fb) items[k] = { ...fb, fallback: true };
  }
  return { updated: national.updated, items };
}

export function assemble(cityId: string, shared: Shared, per: PerCity): AppData {
  const city = cityById(cityId) ?? cityById(DEFAULT_CITY)!;
  return {
    cities: CITIES,
    city,
    basket: BASKET,
    food: { city: per.food ?? EMPTY_FOOD(city.id), national: shared.nationalFood },
    rent: per.rent ?? EMPTY_RENT,
    utilities: mergeUtilities(shared.nationalUtilities, per.utilities),
    benchmarks: shared.benchmarks,
    furnitureItems: FURNITURE_ITEMS,
    furniture: shared.furniture,
    fx: shared.fx,
  };
}
