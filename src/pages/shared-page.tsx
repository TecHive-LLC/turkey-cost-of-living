import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { DICTS } from '../i18n/strings';
import { loadShared } from '../data/loader';
import type { Shared } from '../data/assemble';
import { fmtDate, makeMoney, useRates } from '../ui/common';
import { Layout, usePrefs, type Page } from '../ui/layout';
import type { Dict } from '../i18n/strings';
import type { Lang } from '../engine/types';

export interface PageCtx {
  t: Dict;
  lang: Lang;
  money: (n: number) => string;
  shared: Shared;
}

/** Frame for the pages around the calculator: prefs, rates, shared data and the loading/error states. */
export function SharedPage({ page, lead, children }: { page: Page; lead: (t: Dict) => string; children: (c: PageCtx) => ComponentChildren }) {
  const [prefs, setPrefs] = usePrefs();
  const [shared, setShared] = useState<Shared | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setError(false);
    loadShared().then(setShared, () => setError(true));
  }, [attempt]);
  const { rates, info } = useRates(shared?.fx ?? null);
  const t = DICTS[prefs.lang];
  const money = useMemo(() => makeMoney(prefs.currency, rates, prefs.lang), [prefs, rates]);
  const rateInfo = info.live ? info : { ...info, date: fmtDate(info.date, prefs.lang) };
  return (
    <Layout page={page} lang={prefs.lang} currency={prefs.currency} rates={rates} rateInfo={rateInfo} onPrefs={setPrefs} lead={lead(t)}>
      {error && (
        <div class="msg msg-warn load-msg" role="alert">
          <p>{t.loadFailedGeneric}</p>
          <button class="btn" type="button" onClick={() => setAttempt((a) => a + 1)}>{t.retry}</button>
        </div>
      )}
      {!error && !shared && <p class="load-msg" role="status">{t.loading}</p>}
      {shared && children({ t, lang: prefs.lang, money, shared })}
    </Layout>
  );
}
