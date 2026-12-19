import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Lang } from '../engine/types';
import { DISPLAY_CURRENCIES, type Rates } from '../engine/fx';
import { DICTS, dirOf, fmt } from '../i18n/strings';
import { Select } from './common';

export type Page = 'calc' | 'prices' | 'sources' | 'method';
const PAGES: { id: Page; href: string; key: 'navCalc' | 'navPrices' | 'navSources' | 'navMethod' }[] = [
  { id: 'calc', href: './', key: 'navCalc' },
  { id: 'prices', href: './prices.html', key: 'navPrices' },
  { id: 'sources', href: './sources.html', key: 'navSources' },
  { id: 'method', href: './method.html', key: 'navMethod' },
];

const PREFS = 'tcol:prefs';
export interface Prefs {
  lang: Lang;
  currency: string;
}

function browserLang(): Lang {
  const l = (navigator.language || 'en').slice(0, 2);
  return l === 'tr' || l === 'ar' ? l : 'en';
}

export function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}');
    return {
      lang: p.lang === 'tr' || p.lang === 'ar' || p.lang === 'en' ? p.lang : browserLang(),
      currency: typeof p.currency === 'string' && /^[A-Z]{3}$/.test(p.currency) ? p.currency : 'TRY',
    };
  } catch {
    return { lang: browserLang(), currency: 'TRY' };
  }
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}

/** Language and currency for the pages that have no calculation state of their own. */
export function usePrefs() {
  const [prefs, setPrefs] = useState(readPrefs);
  const set = (patch: Partial<Prefs>) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });
  return [prefs, set] as const;
}

interface LayoutProps {
  page: Page;
  lang: Lang;
  currency: string;
  rates: Rates;
  rateInfo: { live: boolean; date: string; source: string };
  onPrefs: (p: Partial<Prefs>) => void;
  title?: string;
  lead?: string;
  banner?: ComponentChildren;
  children: ComponentChildren;
}

export function Layout({ page, lang, currency, rates, rateInfo, onPrefs, title, lead, banner, children }: LayoutProps) {
  const t = DICTS[lang];
  const rate = rates[currency];
  const pageTitle = title ?? t[PAGES.find((p) => p.id === page)!.key];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
    document.title = page === 'calc' && !title ? t.appTitle : `${pageTitle} · ${t.appTitle}`;
  }, [lang, page, pageTitle, t, title]);

  return (
    <>
      <a class="skip" href="#main">{t.skip}</a>
      <header class="masthead">
        <div class="masthead-inner">
          <div class="brand">
            <a class="brand-name" href="./">{t.appTitle}</a>
            <nav class="nav" aria-label={t.navLabel}>
              <ul>
                {PAGES.map((p) => (
                  <li key={p.id}>
                    <a href={p.href} aria-current={p.id === page ? 'page' : undefined}>{t[p.key]}</a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <div class="prefs">
            <Select label={t.language} value={lang} onChange={(v) => onPrefs({ lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'tr', label: 'Türkçe' }, { value: 'ar', label: 'العربية' }]} />
            <Select label={t.currency} value={currency} onChange={(v) => onPrefs({ currency: v })} options={DISPLAY_CURRENCIES.filter((c) => rates[c]).map((c) => ({ value: c, label: c }))} />
            {currency !== 'TRY' && rate && (
              <p class="hint rate">
                {fmt(t.rateNote, { cur: currency, rate: rate.toFixed(rate < 1 ? 4 : 2), source: `${rateInfo.source} (${rateInfo.live ? t.rateLive : t.rateStored})`, date: rateInfo.date })}
              </p>
            )}
          </div>
        </div>
        {banner}
      </header>
      <main id="main" tabIndex={-1} class={`page page-${page}`}>
        {page !== 'calc' && (
          <div class="page-head">
            <h1>{pageTitle}</h1>
            {lead && <p class="lead">{lead}</p>}
          </div>
        )}
        {children}
      </main>
      <footer class="footer">
        <p>{t.footer}</p>
        <p>
          <a href="https://github.com/TecHive-LLC/turkey-cost-of-living" rel="noopener">GitHub</a>
        </p>
      </footer>
    </>
  );
}
