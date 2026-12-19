import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { AppState, Lang, Range } from '../engine/types';
import { fmt, type Dict } from '../i18n/strings';
import { convert, formatMoney, fromErApi, type Rates } from '../engine/fx';
import type { BudgetResult } from '../engine/budget';
import type { AppData, FxData } from '../engine/data-types';

export interface Ctx {
  state: AppState;
  update: (fn: (s: AppState) => void) => void;
  t: Dict;
  lang: Lang;
  rates: Rates;
  rateInfo: { live: boolean; date: string; source: string };
  budget: BudgetResult;
  data: AppData;
  /** Format an amount given in TRY in the display currency. */
  money: (tryAmount: number) => string;
}

export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);

export function makeMoney(currency: string, rates: Rates, lang: Lang) {
  return (x: number) => formatMoney(convert(x, currency, rates), currency, lang);
}

export const rangeText = (r: Range, money: (n: number) => string) =>
  Math.round(r.low) === Math.round(r.high) ? money(r.mid) : `${money(r.low)} – ${money(r.high)}`;

/** Live exchange rates (open.er-api.com, CORS-enabled) with the bundled TCMB file as fallback. */
export function useRates(fx: FxData | null) {
  const fallback = {
    rates: fx?.rates ?? { TRY: 1 },
    info: { live: false, date: String(fx?.sources[0]?.date ?? fx?.fetched_at ?? ''), source: 'TCMB' },
  };
  const [live, setLive] = useState<{ rates: Rates; info: typeof fallback.info } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('https://open.er-api.com/v6/latest/TRY', { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((j) => {
        const live = fromErApi(j);
        // Live rates are newer than the daily TCMB file, so they replace it; TCMB stays the offline fallback.
        if (Object.keys(live).length > 10) setLive({ rates: live, info: { live: true, date: String(j.time_last_update_utc ?? '').slice(5, 16), source: 'ExchangeRate-API' } });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  return live ? { rates: { ...fallback.rates, ...live.rates }, info: live.info } : fallback;
}

interface NumProps {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  hideLabel?: boolean;
  suffix?: string;
  id?: string;
  className?: string;
}

/** Number input that allows an empty value (null = use default). */
let numSeq = 0;
/** Number input that allows an empty value (null = use default). Says why a value is not accepted. */
export function Num({ value, onChange, placeholder, min = 0, max, step = 1, label, hideLabel, suffix, id, className }: NumProps) {
  const { t } = useApp() ?? {};
  const [text, setText] = useState(value == null ? '' : String(value));
  const [err, setErr] = useState('');
  const [errId] = useState(() => `num-err-${numSeq++}`);
  useEffect(() => {
    const parsed = text.trim() === '' ? null : Number(text.replace(',', '.'));
    if (parsed !== value) setText(value == null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <label class={`num ${className ?? ''}`}>
      <span class={hideLabel ? 'sr-only' : 'num-label'}>{label}</span>
      <span class="num-field">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onInput={(e) => {
            const raw = (e.target as HTMLInputElement).value;
            setText(raw);
            if (raw.trim() === '') {
              setErr('');
              return onChange(null);
            }
            const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
            if (Number.isFinite(n) && n >= min && (max == null || n <= max)) {
              setErr('');
              onChange(n);
            } else if (t) setErr(fmt(max == null ? t.numInvalid : t.numRange, { min, max: max ?? '' }));
          }}
          aria-label={hideLabel ? label : undefined}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? errId : undefined}
          data-step={step}
        />
        {suffix && <span class="num-suffix">{suffix}</span>}
      </span>
      {err && <span class="num-err" id={errId}>{err}</span>}
    </label>
  );
}

let selSeq = 0;
export function Select<T extends string>({ value, options, onChange, label, hideLabel }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; hideLabel?: boolean }) {
  const [id] = useState(() => `sel-${selSeq++}`);
  return (
    <div class="select">
      <label for={id} class={hideLabel ? 'sr-only' : 'num-label'}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as T)}>
        {options.map((o) => (
          <option value={o.value} key={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label class="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Step({ n, title, id, children, lead }: { n: number; title: string; id: string; lead?: string; children: preact.ComponentChildren }) {
  return (
    <section class="step" id={id} aria-labelledby={`${id}-h`} tabIndex={-1}>
      <h2 id={`${id}-h`}>
        <span class="step-n" aria-hidden="true">{n}</span>
        {title}
      </h2>
      {lead && <p class="lead">{lead}</p>}
      {children}
    </section>
  );
}

export const Tag = ({ kind, children }: { kind: 'warn' | 'info' | 'ok'; children: preact.ComponentChildren }) => <span class={`tag tag-${kind}`}>{children}</span>;

export function fmtDate(iso: string | null | undefined, lang: Lang) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'ar' ? 'ar' : lang === 'tr' ? 'tr-TR' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
}
