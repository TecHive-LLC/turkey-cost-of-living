// All data is bundled at build time; the daily workflow commits new JSON and redeploys.
import basket from '../config/basket.json';
import furnitureCfg from '../config/furniture.json';
import food from '../data/prices-food.json';
import rent from '../data/rent-duzce.json';
import utilities from '../data/utilities-duzce.json';
import benchmarks from '../data/benchmarks.json';
import furniture from '../data/prices-furniture.json';
import fx from '../data/fx.json';
import type { AppData } from './engine/data-types';

export const DATA = {
  basket: basket.items,
  food,
  rent,
  utilities,
  benchmarks,
  furnitureItems: furnitureCfg.items,
  furniture,
  fx,
} as unknown as AppData;

export const DATA_DATES: Record<string, string> = {
  food: DATA.food.fetched_at,
  rent: DATA.rent.fetched_at,
  furniture: DATA.furniture.fetched_at,
  fx: DATA.fx.fetched_at,
  curated: DATA.utilities.updated,
};
