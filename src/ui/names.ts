import type { City } from '../engine/data-types';
import type { Lang } from '../engine/types';

const CHAIN_NAMES: Record<string, string> = {
  bim: 'BİM', a101: 'A101', sok: 'ŞOK', migros: 'Migros', carrefour: 'CarrefourSA', hakmar: 'Hakmar', tarim_kredi: 'Tarım Kredi',
};
export const chainName = (c: string) => (Object.hasOwn(CHAIN_NAMES, c) ? CHAIN_NAMES[c] : c);
export const cityName = (c: City | undefined, lang: Lang) => c?.names[lang] ?? '';

/** Emlakjet URL slugs are lower-case ASCII: "Kadıköy" → "kadikoy". */
export const trSlug = (s: string) =>
  s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Fill a search URL template: {q} query, {city} name, {citySlug}, {plate}. */
export function fillLink(tpl: string, q: string, city?: City) {
  return tpl
    .replace('{q}', encodeURIComponent(q))
    .replace('{city}', encodeURIComponent(city?.names.tr ?? ''))
    .replace('{citySlug}', city ? trSlug(city.names.en) : '')
    .replace('{plate}', city ? String(city.plate) : '');
}
