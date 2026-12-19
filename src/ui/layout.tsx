import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Lang } from '../engine/types';
import { DISPLAY_CURRENCIES, type Rates } from '../engine/fx';
import { DICTS, dirOf, fmt } from '../i18n/strings';
import { LogoMark } from './logo';
import { Picker } from './pickers';
import { BookOpen, Calculator, ChartBar, CurrencyBadge, Database, Ico, Languages, Menu, X } from './icons';

const LANGS: { value: Lang; label: string; short: string }[] = [
  { value: 'en', label: 'English', short: 'EN' },
  { value: 'tr', label: 'Türkçe', short: 'TR' },
  { value: 'ar', label: 'العربية', short: 'ع' },
];

export type Page = 'calc' | 'prices' | 'sources' | 'method';
const PAGES: { id: Page; href: string; key: 'navCalc' | 'navPrices' | 'navSources' | 'navMethod'; icon: typeof Calculator }[] = [
  { id: 'calc', href: './', key: 'navCalc', icon: Calculator },
  { id: 'prices', href: './prices.html', key: 'navPrices', icon: ChartBar },
  { id: 'sources', href: './sources.html', key: 'navSources', icon: Database },
  { id: 'method', href: './method.html', key: 'navMethod', icon: BookOpen },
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
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
    document.title = page === 'calc' && !title ? t.appTitle : `${pageTitle} · ${t.appTitle}`;
  }, [lang, page, pageTitle, t, title]);
  // A shadow under the bar once the page has scrolled under it.
  useEffect(() => {
    if (!sentinel.current || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting));
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, []);

  const names = (() => {
    try {
      return new Intl.DisplayNames([lang === 'ar' ? 'ar' : lang], { type: 'currency' });
    } catch {
      return null;
    }
  })();
  const rateLine = currency !== 'TRY' && rate
    ? fmt(t.rateNote, { cur: currency, rate: rate.toFixed(rate < 1 ? 4 : 2), source: `${rateInfo.source} (${rateInfo.live ? t.rateLive : t.rateStored})`, date: rateInfo.date })
    : null;

  return (
    <>
      <a class="skip" href="#main">{t.skip}</a>
      <div ref={sentinel} class="top-sentinel" aria-hidden="true" />
      <header class={`masthead ${scrolled ? 'scrolled' : ''}`}>
        <div class="masthead-inner">
          <a class="brand" href="./">
            <LogoMark size={34} />
            <span class="brand-name">{t.appTitle}</span>
          </a>
          <button type="button" class="menu-btn" aria-expanded={menu} aria-controls="site-nav" onClick={() => setMenu((m) => !m)}>
            <Ico as={menu ? X : Menu} size={20} />
            <span>{t.menu}</span>
          </button>
          <nav id="site-nav" class={`nav ${menu ? 'open' : ''}`} aria-label={t.navLabel}>
            <ul>
              {PAGES.map((p) => (
                <li key={p.id}>
                  <a href={p.href} aria-current={p.id === page ? 'page' : undefined}>
                    <Ico as={p.icon} size={17} />
                    <span>{t[p.key]}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div class="prefs">
            <Picker
              label={t.language}
              value={lang}
              onChange={(v) => onPrefs({ lang: v as Lang })}
              button={<><Ico as={Languages} size={18} /><span class="pick-code">{LANGS.find((l) => l.value === lang)?.short}</span></>}
              options={LANGS.map((l) => ({ value: l.value, label: l.label, view: <span class="opt" lang={l.value}><span class="opt-code">{l.short}</span>{l.label}</span> }))}
            />
            <Picker
              label={t.currency}
              value={currency}
              onChange={(v) => onPrefs({ currency: v })}
              button={<><CurrencyBadge code={currency} size="s" /><span class="pick-code">{currency}</span></>}
              options={DISPLAY_CURRENCIES.filter((c) => rates[c]).map((c) => {
                const name = names?.of(c) ?? c;
                return { value: c, label: `${c} ${name}`, view: <span class="opt"><CurrencyBadge code={c} size="s" /><span class="opt-code">{c}</span><span class="opt-name">{name}</span></span> };
              })}
              footer={<p class="hint">{t.currencyNote}</p>}
            />
          </div>
        </div>
        {banner}
      </header>
      {rateLine && <p class="rate-strip">{rateLine}</p>}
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
        <div class="footer-inner">
          <LogoMark size={22} />
          <p>{t.footer}</p>
          <p>
            <a href="https://github.com/TecHive-LLC/turkey-cost-of-living" rel="noopener">GitHub</a>
          </p>
        </div>
      </footer>
    </>
  );
}
