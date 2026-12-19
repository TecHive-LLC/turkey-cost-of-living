import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AppState, Lang } from './engine/types';
import { computeBudget } from './engine/budget';
import { DISPLAY_CURRENCIES } from './engine/fx';
import { DATA } from './data';
import { DICTS, dirOf, fmt } from './i18n/strings';
import { defaultState, sanitize, stateFromHash } from './state/state';
import { AppCtx, Select, makeMoney, useRates, fmtDate } from './ui/common';
import { Bills, Food, Furniture, Household, Housing, Other, School, Sources } from './ui/sections';
import { Receipt } from './ui/receipt';

const STORE = 'duzce-col:v1';

function browserLang(): Lang {
  const l = (navigator.language || 'en').slice(0, 2);
  return l === 'tr' || l === 'ar' ? l : 'en';
}

/** Removes #s=… once it has been read, so a reload continues from the autosave instead of the link snapshot. */
function clearShareHash() {
  if (location.hash.startsWith('#s=')) history.replaceState(null, '', location.pathname + location.search);
}

/** Initial state: shared link > autosave > defaults. */
function initialState(): { state: AppState; linkError: boolean } {
  try {
    const fromLink = stateFromHash(location.hash);
    if (fromLink) {
      clearShareHash();
      return { state: fromLink, linkError: false };
    }
  } catch {
    clearShareHash();
    return { state: defaultState(browserLang()), linkError: true };
  }
  try {
    const saved = localStorage.getItem(STORE);
    if (saved) return { state: sanitize(JSON.parse(saved)), linkError: false };
  } catch {
    /* ignore corrupt autosave */
  }
  return { state: defaultState(browserLang()), linkError: false };
}

export function App() {
  const [{ state, linkError }, setAll] = useState(initialState);
  const update = (fn: (s: AppState) => void) =>
    setAll((prev) => {
      const next = structuredClone(prev.state);
      fn(next);
      return { state: next, linkError: false };
    });

  const { rates, info } = useRates();
  const t = DICTS[state.lang];
  const budget = useMemo(() => computeBudget(state, DATA), [state]);
  const money = useMemo(() => makeMoney(state.currency, rates, state.lang), [state.currency, rates, state.lang]);

  useEffect(() => {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = dirOf(state.lang);
    document.title = state.title ? `${state.title} · ${t.appTitle}` : t.appTitle;
  }, [state.lang, state.title, t]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  }, [state]);

  // A pasted share link opened in the same tab.
  useEffect(() => {
    const onHash = () => {
      try {
        const s = stateFromHash(location.hash);
        if (s) setAll({ state: s, linkError: false });
      } catch {
        setAll((p) => ({ ...p, linkError: true }));
      } finally {
        clearShareHash();
      }
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const rate = rates[state.currency];
  const ctx = { state, update, t, lang: state.lang, rates, rateInfo: info, budget, money };
  return (
    <AppCtx.Provider value={ctx}>
      <header class="masthead">
        <div class="masthead-inner">
          <div>
            <h1>{t.appTitle}</h1>
            <p class="lead">{t.appLead}</p>
          </div>
          <div class="prefs">
            <Select label={t.language} value={state.lang} onChange={(v) => update((s) => { s.lang = v; })} options={[{ value: 'en', label: 'English' }, { value: 'tr', label: 'Türkçe' }, { value: 'ar', label: 'العربية' }]} />
            <Select label={t.currency} value={state.currency} onChange={(v) => update((s) => { s.currency = v; })} options={DISPLAY_CURRENCIES.filter((c) => rates[c]).map((c) => ({ value: c, label: c }))} />
            {state.currency !== 'TRY' && rate && (
              <p class="hint rate">
                {fmt(t.rateNote, { cur: state.currency, rate: rate.toFixed(rate < 1 ? 4 : 2), source: `${info.source} (${info.live ? t.rateLive : t.rateStored})`, date: info.live ? info.date : fmtDate(DATA.fx.fetched_at, state.lang) })}
              </p>
            )}
          </div>
        </div>
        {linkError && <p class="msg msg-warn banner" role="alert">{t.linkFailed}</p>}
      </header>
      <main class="layout">
        <div class="steps">
          <Household />
          <Food />
          <Housing />
          <Bills />
          <School />
          <Other />
          <Furniture />
          <Sources />
        </div>
        <Receipt />
      </main>
      <footer class="footer">
        <p>{t.footer}</p>
      </footer>
    </AppCtx.Provider>
  );
}
