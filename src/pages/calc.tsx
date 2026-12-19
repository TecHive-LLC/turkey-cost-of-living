import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AppState } from '../engine/types';
import type { AppData } from '../engine/data-types';
import { computeBudget } from '../engine/budget';
import { DICTS, fmt } from '../i18n/strings';
import { defaultState, sanitize, stateFromHash } from '../state/state';
import { assemble, cityById } from '../data/assemble';
import { loadCity, loadShared } from '../data/loader';
import { AppCtx, fmtDate, makeMoney, useRates } from '../ui/common';
import { Layout, readPrefs, savePrefs } from '../ui/layout';
import { Where } from '../ui/calc/where';
import { Food } from '../ui/calc/food';
import { Housing } from '../ui/calc/housing';
import { Bills, Other, School } from '../ui/calc/bills';
import { Furniture } from '../ui/calc/furniture';
import { StepNav } from '../ui/calc/stepnav';
import { MobileTotal, Receipt } from '../ui/receipt';
import { cityName } from '../ui/names';
import '../styles.css';

const STORE = 'tcol:state:v2';
/** v1 (Düzce only) autosaved here on the same origin; read once so nobody loses their work. */
const OLD_STORE = 'duzce-col:v1';

/** Removes #s=… once it has been read, so a reload continues from the autosave instead of the link snapshot. */
function clearShareHash() {
  if (location.hash.startsWith('#s=')) history.replaceState(null, '', location.pathname + location.search);
}

/** Initial state: shared link > autosave > defaults (with the language and currency used on the other pages). */
function initialState(): { state: AppState; linkError: boolean } {
  const prefs = readPrefs();
  const fresh = () => ({ ...defaultState(prefs.lang), currency: prefs.currency });
  try {
    const fromLink = stateFromHash(location.hash);
    if (fromLink) {
      clearShareHash();
      return { state: fromLink, linkError: false };
    }
  } catch {
    clearShareHash();
    return { state: fresh(), linkError: true };
  }
  // ?city=… from the comparison page: open the saved calculation in that city.
  const asked = new URLSearchParams(location.search).get('city');
  if (asked) history.replaceState(null, '', location.pathname + location.hash);
  const withCity = (s: AppState): AppState => (asked && cityById(asked) && asked !== s.city ? { ...s, city: asked, housing: { ...s.housing, district: 'all' } } : s);
  for (const key of [STORE, OLD_STORE]) {
    try {
      const saved = localStorage.getItem(key);
      if (saved) return { state: withCity({ ...sanitize(JSON.parse(saved)), lang: prefs.lang, currency: prefs.currency }), linkError: false };
    } catch {
      /* ignore corrupt autosave */
    }
  }
  return { state: withCity(fresh()), linkError: false };
}

type Load<T> = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ok'; value: T };

function App() {
  const [{ state, linkError }, setAll] = useState(initialState);
  const update = (fn: (s: AppState) => void) =>
    setAll((prev) => {
      const next = structuredClone(prev.state);
      fn(next);
      return { state: next, linkError: false };
    });

  const [shared, setShared] = useState<Load<Awaited<ReturnType<typeof loadShared>>>>({ status: 'loading' });
  const [city, setCity] = useState<{ id: string; per: Awaited<ReturnType<typeof loadCity>> } | null>(null);
  const [cityError, setCityError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    loadShared().then(
      (value) => setShared({ status: 'ok', value }),
      (e) => setShared({ status: 'error', error: String(e?.message ?? e) }),
    );
  }, [attempt]);
  useEffect(() => {
    let live = true;
    setCityError(false);
    loadCity(state.city).then(
      (per) => live && setCity({ id: state.city, per }),
      () => live && setCityError(true),
    );
    return () => {
      live = false;
    };
  }, [state.city, attempt]);

  // Keep showing the previous city's numbers while the next one loads, with a notice.
  const data: AppData | null = useMemo(
    () => (shared.status === 'ok' && city ? assemble(city.id, shared.value, city.per) : null),
    [shared, city],
  );
  const loadingCity = !!data && city?.id !== state.city;

  const { rates, info } = useRates(shared.status === 'ok' ? shared.value.fx : null);
  const t = DICTS[state.lang];
  const budget = useMemo(() => (data ? computeBudget(state, data) : null), [state, data]);
  const money = useMemo(() => makeMoney(state.currency, rates, state.lang), [state.currency, rates, state.lang]);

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

  const onPrefs = (p: { lang?: AppState['lang']; currency?: string }) => {
    update((s) => Object.assign(s, p));
    savePrefs({ lang: p.lang ?? state.lang, currency: p.currency ?? state.currency });
  };
  const target = cityName(cityById(state.city), state.lang);
  const failed = shared.status === 'error' || (cityError && !data);
  const rateInfo = info.live ? info : { ...info, date: fmtDate(info.date, state.lang) };

  return (
    <Layout
      page="calc"
      lang={state.lang}
      currency={state.currency}
      rates={rates}
      rateInfo={rateInfo}
      onPrefs={onPrefs}
      title={state.title || undefined}
      banner={linkError && <p class="msg msg-warn banner" role="alert">{t.linkFailed}</p>}
    >
      <div class="calc-head">
        <h1>{t.appTitle}</h1>
        <p class="lead">{t.appLead}</p>
      </div>
      {failed && (
        <div class="msg msg-warn load-msg" role="alert">
          <p>{fmt(t.loadFailed, { city: target })}</p>
          <button class="btn" type="button" onClick={() => { setShared({ status: 'loading' }); setAttempt((a) => a + 1); }}>{t.retry}</button>
        </div>
      )}
      {!failed && !data && <p class="load-msg" role="status">{fmt(t.loadingCity, { city: target })}</p>}
      {data && budget && (
        <AppCtx.Provider value={{ state, update, t, lang: state.lang, rates, rateInfo, budget, money, data }}>
          {(loadingCity || cityError) && (
            <p class={`msg ${cityError ? 'msg-warn' : ''} load-msg sticky-msg`} role="status">
              {cityError ? fmt(t.loadFailed, { city: target }) : fmt(t.loadingCity, { city: target })}
            </p>
          )}
          <div class="layout">
            <StepNav />
            <div class="steps">
              <Where />
              <Food />
              <Housing />
              <Bills />
              <School />
              <Other />
              <Furniture />
            </div>
            <Receipt />
          </div>
          <MobileTotal />
        </AppCtx.Provider>
      )}
    </Layout>
  );
}

render(<App />, document.getElementById('app')!);
