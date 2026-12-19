// Rates are "TRY per 1 unit of currency". TRY is always 1.
export type Rates = Record<string, number>;

export function convert(amountTry: number, currency: string, rates: Rates): number {
  if (currency === 'TRY') return amountTry;
  const r = rates[currency];
  if (!r || r <= 0) return NaN;
  return amountTry / r;
}

export function toTry(amount: number, currency: string, rates: Rates): number {
  if (currency === 'TRY') return amount;
  const r = rates[currency];
  return r ? amount * r : NaN;
}

/** Convert an open.er-api response (base TRY: units of X per 1 TRY) to TRY-per-unit rates. */
export function fromErApi(json: { rates?: Record<string, number> }): Rates {
  const out: Rates = { TRY: 1 };
  for (const [k, v] of Object.entries(json.rates ?? {})) if (v > 0) out[k] = 1 / v;
  return out;
}

export const DISPLAY_CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'QAR', 'KWD', 'EGP', 'JOD', 'MAD', 'RUB', 'CHF', 'CAD', 'AUD'];

export function formatMoney(amount: number, currency: string, lang: string): string {
  if (!Number.isFinite(amount)) return '—';
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : lang === 'tr' ? 'tr-TR' : 'en-GB';
  const digits = Math.abs(amount) >= 100 || currency === 'TRY' ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount.toFixed(digits)} ${currency}`;
  }
}

/** Short sign for each display currency, used in the round currency badges. */
export const CURRENCY_SYMBOL: Record<string, string> = {
  TRY: '₺', USD: '$', EUR: '€', GBP: '£', SAR: '﷼', AED: 'د.إ', QAR: 'ر.ق', KWD: 'د.ك', EGP: 'E£', JOD: 'د.أ', MAD: 'د.م', RUB: '₽', CHF: 'Fr', CAD: 'C$', AUD: 'A$',
};
