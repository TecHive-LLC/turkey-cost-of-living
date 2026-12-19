import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Lang } from '../engine/types';
import { fmt } from '../i18n/strings';
import { useApp } from './common';
import { CurrencyBadge, Ico, Minus, Plus, RotateCcw } from './icons';

let seq = 0;
const useId = (p: string) => useState(() => `${p}-${seq++}`)[0];

const LOCALE: Record<Lang, string> = { en: 'en-GB', tr: 'tr-TR', ar: 'ar-u-nu-latn' };

/**
 * Read a number the way people type it: "12500", "12.500" or "12,500" (thousands), "12,5" or "12.5" (decimal),
 * Arabic-Indic digits too. One separator followed by exactly three digits is a thousands separator.
 */
export function parseNum(raw: string): number | null {
  let s = raw.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\s'’٬_]/g, '');
  if (!s) return null;
  // "٫" is only ever a decimal mark; "٬" (dropped above) only ever a thousands mark.
  if (s.includes('٫')) {
    const n = Number(s.replace(/[.,]/g, '').replace('٫', '.'));
    return Number.isFinite(n) ? n : NaN;
  }
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  const dots = s.split('.').length - 1;
  const commas = s.split(',').length - 1;
  if (dots && commas) {
    const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    s = s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.');
  } else if (dots + commas > 0) {
    const sep = dots ? '.' : ',';
    const parts = s.split(sep);
    const thousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length > 0 && parts[0] !== '0');
    s = thousands ? parts.join('') : parts.join('.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export const groupNum = (n: number, lang: Lang, digits = 2) => n.toLocaleString(LOCALE[lang], { maximumFractionDigits: digits });

/** Label, hint, error and the "Use default" reset around one control. */
function Field({ id, label, hint, err, errId, onReset, resetLabel, children, className, hideLabel }: {
  id: string; label: string; hint?: ComponentChildren; err?: string; errId: string; onReset?: () => void; resetLabel?: string; children: ComponentChildren; className?: string; hideLabel?: boolean;
}) {
  return (
    <div class={`field ${className ?? ''}`}>
      <div class="field-top">
        <label class={hideLabel ? 'sr-only' : 'field-label'} for={id}>{label}</label>
        {onReset && (
          <button type="button" class="link-btn" onClick={onReset}>
            <Ico as={RotateCcw} size={14} />
            {resetLabel}
            {hideLabel && <span class="sr-only">: {label}</span>}
          </button>
        )}
      </div>
      {children}
      {err ? <p class="field-err" id={errId}>{err}</p> : hint ? <div class="field-hint" id={`${id}-hint`}>{hint}</div> : null}
    </div>
  );
}

interface MoneyProps {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  /** The figure used when the field is empty; shown as the placeholder and in the hint. */
  fallback?: number | null;
  hint?: ComponentChildren;
  unit?: string; // e.g. "a month"
  max?: number;
  className?: string;
  required?: boolean; // no fallback: empty means 0
  kind?: 'money' | 'percent';
  hideLabel?: boolean;
}

/** An amount in Turkish lira: ₺ badge, grouped digits once you leave the field, and a reset to the default. */
export function MoneyField({ label, value, onChange, fallback, hint, unit, max = 1e8, className, required, kind = 'money', hideLabel }: MoneyProps) {
  const { t, lang } = useApp();
  const id = useId('money');
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(value == null ? '' : String(value));
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!focused) setText(value == null ? '' : groupNum(value, lang));
  }, [value, focused, lang]);
  const commit = (raw: string) => {
    setText(raw);
    const n = parseNum(raw);
    if (n == null) {
      setErr('');
      return onChange(required ? 0 : null);
    }
    if (Number.isNaN(n) || n < 0 || n > max) return setErr(fmt(t.numRange, { min: 0, max: groupNum(max, lang) }));
    setErr('');
    onChange(n);
  };
  const show = (v: number) => (kind === 'percent' ? `${groupNum(v, lang, 1)}%` : `₺${groupNum(v, lang, 0)}`);
  const def = fallback != null ? fmt(t.defaultIs, { v: show(fallback) }) : null;
  return (
    <Field
      id={id}
      label={label}
      className={`money ${className ?? ''}`}
      hideLabel={hideLabel}
      err={err}
      errId={`${id}-err`}
      hint={hint || def ? <>{def && value != null ? <span>{def}</span> : null}{hint}</> : undefined}
      onReset={value != null && fallback != null ? () => { setErr(''); onChange(null); } : undefined}
      resetLabel={t.useDefault}
    >
      <div class={`control money-control ${err ? 'invalid' : ''}`}>
        {kind === 'money' ? <CurrencyBadge code="TRY" size="s" /> : <span class="cur-badge cur-s pct-badge" aria-hidden="true">%</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={fallback != null ? groupNum(fallback, lang, kind === 'percent' ? 1 : 0) : '0'}
          onFocus={() => { setFocused(true); setText(value == null ? '' : String(value)); }}
          onBlur={() => { setFocused(false); setErr(''); }}
          onInput={(e) => commit((e.target as HTMLInputElement).value)}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-err` : hint || def ? `${id}-hint` : undefined}
        />
        {unit && <span class="control-unit">{unit}</span>}
      </div>
    </Field>
  );
}

interface StepperProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  unit?: string;
  hint?: ComponentChildren;
  hideLabel?: boolean;
  /** Shown as a reset button when the value differs from this. */
  auto?: number;
  onReset?: () => void;
  className?: string;
}

/** − value + : large buttons, and the number can still be typed. */
export function Stepper({ label, value, onChange, min = 0, max = 999, step = 1, decimals = 0, unit, hint, hideLabel, onReset, className }: StepperProps) {
  const { t, lang } = useApp();
  const id = useId('step');
  const shown = (v: number) => groupNum(v, lang, decimals);
  const [text, setText] = useState(shown(value));
  const [focused, setFocused] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!focused) setText(shown(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused, lang]);
  const round = (v: number) => Math.round(v * 10 ** decimals) / 10 ** decimals;
  const clamp = (v: number) => Math.min(max, Math.max(min, round(v)));
  const bump = (d: number) => {
    const next = clamp(value + d);
    setErr('');
    setText(shown(next));
    if (next !== value) onChange(next);
  };
  const control = (
    <div class={`control stepper ${err ? 'invalid' : ''}`}>
      <button type="button" class="step-btn" onClick={() => bump(-step)} aria-disabled={value <= min} aria-label={`${t.qtyLess}: ${label}`}>
        <Ico as={Minus} size={16} />
      </button>
      <input
        id={id}
        type="text"
        inputMode={decimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={text}
        aria-label={hideLabel ? label : undefined}
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? `${id}-err` : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); setErr(''); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); bump(step); }
          if (e.key === 'ArrowDown') { e.preventDefault(); bump(-step); }
        }}
        onInput={(e) => {
          const raw = (e.target as HTMLInputElement).value;
          setText(raw);
          const n = parseNum(raw);
          if (n == null) return;
          if (Number.isNaN(n) || n < min || n > max) return setErr(fmt(t.numRange, { min, max }));
          setErr('');
          onChange(round(n));
        }}
      />
      {unit && <span class="control-unit">{unit}</span>}
      <button type="button" class="step-btn" onClick={() => bump(step)} aria-disabled={value >= max} aria-label={`${t.qtyMore}: ${label}`}>
        <Ico as={Plus} size={16} />
      </button>
    </div>
  );
  if (hideLabel)
    return (
      <div class={`stepper-wrap ${className ?? ''}`}>
        {control}
        {onReset && (
          <button type="button" class="icon-btn" onClick={onReset} title={t.resetQty}>
            <Ico as={RotateCcw} size={15} />
            <span class="sr-only">{t.resetQty}: {label}</span>
          </button>
        )}
        {err && <p class="field-err" id={`${id}-err`}>{err}</p>}
      </div>
    );
  return (
    <Field id={id} label={label} hint={hint} err={err} errId={`${id}-err`} onReset={onReset} resetLabel={t.useDefault} className={className}>
      {control}
    </Field>
  );
}

/** A choice of 2–4 options as a pill bar (native radio buttons, so arrow keys work). */
export function Segmented<T extends string>({ label, value, options, onChange, hideLabel, className }: {
  label: string; value: T; options: { value: T; label: string; icon?: ComponentType<any> }[]; onChange: (v: T) => void; hideLabel?: boolean; className?: string;
}) {
  const name = useId('seg');
  return (
    <fieldset class={`field seg-field ${className ?? ''}`}>
      <legend class={hideLabel ? 'sr-only' : 'field-label'}>{label}</legend>
      <div class="seg">
        {options.map((o) => (
          <label key={o.value} class={o.value === value ? 'on' : ''}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.icon && <Ico as={o.icon} size={16} />}
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** On/off. */
export function Switch({ label, checked, onChange, hint, className }: { label: ComponentChildren; checked: boolean; onChange: (v: boolean) => void; hint?: ComponentChildren; className?: string }) {
  return (
    <label class={`switch ${className ?? ''}`}>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span class="switch-track" aria-hidden="true"><span class="switch-thumb" /></span>
      <span class="switch-text">
        <span>{label}</span>
        {hint && <span class="field-hint">{hint}</span>}
      </span>
    </label>
  );
}

/** A range with its value read out next to it, and the ends labelled. */
export function Slider({ label, value, onChange, min, max, step, format }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; format: (v: number) => string }) {
  const id = useId('range');
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div class="field slider">
      <div class="field-top">
        <label class="field-label" for={id}>{label}</label>
        <output for={id} class="slider-out">{format(value)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--pct': `${pct}%` }}
        aria-valuetext={format(value)}
        onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
      />
      <div class="slider-ends" aria-hidden="true"><span>{format(min)}</span><span>{format(max)}</span></div>
    </div>
  );
}

/** Native select, restyled, for long option lists (districts, chains, sellers). */
export function SelectField<T extends string>({ label, value, options, onChange, hint, className }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; hint?: ComponentChildren; className?: string }) {
  const id = useId('sel');
  return (
    <Field id={id} label={label} hint={hint} errId={`${id}-err`} className={className}>
      <div class="control select-control">
        <select id={id} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value as T)} aria-describedby={hint ? `${id}-hint` : undefined}>
          {options.map((o) => <option value={o.value} key={o.value}>{o.label}</option>)}
        </select>
      </div>
    </Field>
  );
}
