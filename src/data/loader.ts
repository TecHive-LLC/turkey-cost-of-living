import { assemble, type PerCity, type Shared } from './assemble';
import type { AppData } from '../engine/data-types';

const base = `${import.meta.env.BASE_URL}data/`;
const cache = new Map<string, Promise<unknown>>();

/** Fetches a data file once per page load. Missing optional files resolve to null. */
function get<T>(path: string, optional = false): Promise<T | null> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(base + path)
        .then((r) => {
          const json = /json/.test(r.headers.get('content-type') ?? '');
          if (r.ok && json) return r.json();
          // A file that does not exist (404, or an HTML page some static hosts send instead with 200) means "no data".
          if (optional && (r.status === 404 || (r.ok && !json))) return null;
          throw new Error(`${path}: HTTP ${r.status}`);
        })
        .catch((e) => {
          // Network errors and server errors are not cached, so Retry can try again.
          cache.delete(path);
          throw e;
        }),
    );
  }
  return cache.get(path) as Promise<T | null>;
}

export async function loadShared(): Promise<Shared> {
  const [benchmarks, furniture, fx, nationalFood, nationalUtilities] = await Promise.all([
    get<Shared['benchmarks']>('benchmarks.json'),
    get<Shared['furniture']>('furniture.json'),
    get<Shared['fx']>('fx.json'),
    get<Shared['nationalFood']>('food/national.json'),
    get<Shared['nationalUtilities']>('utilities/national.json'),
  ]);
  return { benchmarks: benchmarks!, furniture: furniture!, fx: fx!, nationalFood: nationalFood!, nationalUtilities: nationalUtilities! };
}

export async function loadCity(id: string): Promise<PerCity> {
  const [food, rent, utilities] = await Promise.all([
    get<PerCity['food']>(`food/${id}.json`, true),
    get<PerCity['rent']>(`rent/${id}.json`, true),
    get<PerCity['utilities']>(`utilities/${id}.json`, true),
  ]);
  return { food, rent, utilities };
}

export async function loadData(cityId: string): Promise<AppData> {
  const [shared, per] = await Promise.all([loadShared(), loadCity(cityId)]);
  return assemble(cityId, shared, per);
}

/** Dates and status for the sources page. */
export const loadStatus = () => get<Record<string, { ok: boolean; last_attempt: string; last_success: string | null }>>('status.json', true);
