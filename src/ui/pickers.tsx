import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Check, ChevronDown, Ico, MapPin } from './icons';

let seq = 0;
const useId = (p: string) => useState(() => `${p}-${seq++}`)[0];

export interface PickOption {
  value: string;
  label: string; // read by screen readers and used for type-ahead
  view?: ComponentChildren; // what the option shows
}

/**
 * A button that opens a list to choose from (ARIA listbox pattern): arrows, Home/End, type-ahead,
 * Enter or Space to choose, Esc to close. Focus returns to the button.
 */
export function Picker({ label, value, options, onChange, button, footer, className }: {
  label: string; value: string; options: PickOption[]; onChange: (v: string) => void; button: ComponentChildren; footer?: ComponentChildren; className?: string;
}) {
  const id = useId('pick');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (focusBack = true) => {
    setOpen(false);
    if (focusBack) btn.current?.focus();
  };
  const choose = (i: number) => {
    onChange(options[i].value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, id]);

  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === 'ArrowDown') setActive((a) => Math.min(last, a + 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') choose(active);
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') return close(false);
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLocaleLowerCase(), at: now };
      const i = options.findIndex((o) => o.label.toLocaleLowerCase().startsWith(typed.current.text) || o.value.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    } else return;
    e.preventDefault();
  };

  return (
    <div class={`picker ${className ?? ''}`} ref={root}>
      <button
        ref={btn}
        type="button"
        class="picker-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${options.find((o) => o.value === value)?.label ?? value}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            show();
          }
        }}
      >
        {button}
        <Ico as={ChevronDown} size={14} class="picker-caret" />
      </button>
      {open && (
        <div class="picker-pop">
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            onKeyDown={onKey}
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                class={i === active ? 'active' : ''}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
              >
                {o.view ?? o.label}
                {o.value === value && <Ico as={Check} size={16} class="picker-check" />}
              </li>
            ))}
          </ul>
          {footer && <div class="picker-foot">{footer}</div>}
        </div>
      )}
    </div>
  );
}

/** Lower-case, no accents, Turkish dotless i folded: "izmir" finds İzmir, "sanli" finds Şanlıurfa. */
const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

/** Type-to-filter city field (ARIA combobox with a list). */
export function CityCombobox({ label, value, cities, onChange, hint, noMatch }: {
  label: string; value: string; cities: { id: string; name: string; alt: string; plate?: number }[]; onChange: (id: string) => void; hint?: string; noMatch: (q: string) => string;
}) {
  const id = useId('city');
  const current = cities.find((c) => c.id === value);
  const [query, setQuery] = useState<string | null>(null); // null = not typing: show the chosen city
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const q = query == null ? '' : fold(query.trim());
  const shown = q ? cities.filter((c) => fold(c.name).includes(q) || fold(c.alt).includes(q) || String(c.plate ?? '') === q) : cities;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
        setQuery(null);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, id]);

  const choose = (c: (typeof cities)[number]) => {
    onChange(c.id);
    setQuery(null);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      if (!open) setOpen(true);
      setActive((a) => Math.min(shown.length - 1, open ? a + 1 : Math.max(0, shown.findIndex((c) => c.id === value))));
    } else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1));
    else if (e.key === 'Enter' && open && shown[active]) choose(shown[active]);
    else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(null);
    } else return;
    e.preventDefault();
  };

  return (
    <div class="field city-field" ref={root}>
      <label class="field-label" for={id}>{label}</label>
      <div class={`control city-control ${open ? 'open' : ''}`}>
        <Ico as={MapPin} size={20} class="city-pin" />
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellcheck={false}
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${id}-${active}` : undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={query ?? current?.name ?? ''}
          onFocus={(e) => {
            (e.target as HTMLInputElement).select();
            setActive(Math.max(0, cities.findIndex((c) => c.id === value)));
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onInput={(e) => {
            setQuery((e.target as HTMLInputElement).value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKey}
          onBlur={(e) => {
            if (!root.current?.contains(e.relatedTarget as Node)) {
              // Typed down to one city, then moved on: take it rather than silently dropping what was typed.
              if (query && shown.length === 1) choose(shown[0]);
              else { setOpen(false); setQuery(null); }
            }
          }}
        />
        <Ico as={ChevronDown} size={18} class="picker-caret" />
      </div>
      {hint && <p class="field-hint" id={`${id}-hint`}>{hint}</p>}
      <ul id={`${id}-list`} role="listbox" aria-label={label} class="city-list" hidden={!open}>
        {shown.map((c, i) => (
          <li
            key={c.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={c.id === value}
            class={i === active ? 'active' : ''}
            onPointerMove={() => setActive(i)}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => choose(c)}
          >
            <span class="plate" aria-hidden="true">{String(c.plate ?? '').padStart(2, '0')}</span>
            <span class="city-name">{c.name}</span>
            {c.alt !== c.name && <span class="city-alt" lang="tr">{c.alt}</span>}
            {c.id === value && <Ico as={Check} size={16} class="picker-check" />}
          </li>
        ))}
        {!shown.length && <li class="none" role="presentation">{noMatch(query ?? '')}</li>}
      </ul>
    </div>
  );
}
