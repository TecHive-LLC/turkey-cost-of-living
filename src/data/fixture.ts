// Test-only: the same assembled data the browser gets, read from the committed files.
import benchmarks from '../../public/data/benchmarks.json';
import furniture from '../../public/data/furniture.json';
import fx from '../../public/data/fx.json';
import nationalFood from '../../public/data/food/national.json';
import nationalUtilities from '../../public/data/utilities/national.json';
import food from '../../public/data/food/duzce.json';
import rent from '../../public/data/rent/duzce.json';
import utilities from '../../public/data/utilities/duzce.json';
import { assemble, type Shared } from './assemble';

export const SHARED = { benchmarks, furniture, fx, nationalFood, nationalUtilities } as unknown as Shared;
export const DATA = assemble('duzce', SHARED, { food, rent, utilities } as never);
