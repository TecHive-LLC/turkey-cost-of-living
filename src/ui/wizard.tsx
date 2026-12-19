import { useEffect, useRef, useState } from 'preact/hooks';
import type { BudgetResult } from '../engine/budget';
import type { Dict } from '../i18n/strings';
import { fmt } from '../i18n/strings';
import { useApp } from './common';
import { ChevronLeft, ChevronRight, Ico, STEP_ICON, STEPS, type StepId } from './icons';

const TITLE: Record<StepId, keyof Dict> = {
  where: 'stepWhere', food: 'stepFood', housing: 'stepHousing', bills: 'stepBills', school: 'stepSchool', other: 'stepOther', furniture: 'stepFurniture', results: 'stepResults',
};
export const stepTitle = (t: Dict, s: StepId) => t[TITLE[s]] as string;

/** Monthly amount each step adds (furniture: the one-off total). */
export function stepAmounts(b: BudgetResult): Partial<Record<StepId, number>> {
  const cat = (k: string) => b.categories.find((c) => c.key === k)?.range.mid ?? 0;
  return {
    food: cat('food') + cat('hygiene'),
    housing: cat('housing'),
    bills: cat('utilities') + cat('communication') + cat('transport'),
    school: cat('education') + cat('childcare'),
    other: ['health', 'clothing', 'personal', 'leisure', 'restaurants', 'misc'].reduce((s, k) => s + cat(k), 0),
    furniture: b.upfront.furniture,
    results: b.monthly.mid,
  };
}

const STEP_KEY = 'tcol:step';
const isStep = (x: unknown): x is StepId => STEPS.includes(x as StepId);
const fromHash = (): StepId | null => {
  const m = /[#&]step=([a-z]+)/.exec(location.hash);
  return m && isStep(m[1]) ? m[1] : null;
};

/**
 * The current step lives in the address (#step=food) so the browser's Back button goes to the previous step,
 * and in storage so a reload reopens it. Returns the step, the direction of the last move, and go().
 */
export function useStep() {
  const [state, setState] = useState<{ step: StepId; dir: 'fwd' | 'back' | 'none'; moved: boolean }>(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STEP_KEY);
    } catch {
      /* storage blocked */
    }
    return { step: fromHash() ?? (isStep(saved) ? saved : 'where'), dir: 'none', moved: false };
  });
  useEffect(() => {
    if (!fromHash() && !location.hash.startsWith('#s=')) history.replaceState(null, '', `${location.pathname}${location.search}#step=${state.step}`);
    const onPop = () => {
      // Only #step=… moves between steps. Other fragments (the skip link's #main) and share links (#s=, handled in calc.tsx) keep the step.
      if (location.hash && !fromHash()) return;
      const s = fromHash() ?? 'where';
      setState((p) => (p.step === s ? p : { step: s, dir: STEPS.indexOf(s) < STEPS.indexOf(p.step) ? 'back' : 'fwd', moved: true }));
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STEP_KEY, state.step);
    } catch {
      /* storage blocked */
    }
  }, [state.step]);
  const go = (s: StepId) => {
    if (s === state.step) return;
    history.pushState(null, '', `${location.pathname}${location.search}#step=${s}`);
    setState({ step: s, dir: STEPS.indexOf(s) < STEPS.indexOf(state.step) ? 'back' : 'fwd', moved: true });
  };
  return { ...state, go };
}

/** Progress across the top: every step is a link, the current one is marked, and each shows what it adds. */
export function Progress({ step, go }: { step: StepId; go: (s: StepId) => void }) {
  const { t, money, budget } = useApp();
  const amounts = stepAmounts(budget);
  const idx = STEPS.indexOf(step);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [step]);
  return (
    <nav class="progress" aria-label={t.stepsLabel}>
      <div class="progress-inner">
        <p class="progress-now">
          <span>{fmt(t.stepOf, { n: idx + 1, total: STEPS.length })}</span>
          <strong>{stepTitle(t, step)}</strong>
        </p>
        <ol ref={list}>
          {STEPS.map((s, i) => {
            const amt = amounts[s];
            return (
              <li key={s} class={i < idx ? 'past' : i === idx ? 'now' : ''}>
                <a
                  href={`#step=${s}`}
                  aria-current={s === step ? 'step' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    go(s);
                  }}
                >
                  <span class="p-icon" aria-hidden="true"><Ico as={STEP_ICON[s]} size={18} /></span>
                  <span class="p-text">
                    <span class="p-label">{stepTitle(t, s)}</span>
                    <span class="p-amt">{amt != null && amt > 0.5 ? money(amt) : ' '}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
        <div class="progress-track" aria-hidden="true"><span style={{ inlineSize: `${(idx / (STEPS.length - 1)) * 100}%` }} /></div>
      </div>
    </nav>
  );
}

/** Back / Next under a step. Next names the step it leads to. */
export function StepFooter({ step, go }: { step: StepId; go: (s: StepId) => void }) {
  const { t } = useApp();
  const i = STEPS.indexOf(step);
  const prev = STEPS[i - 1];
  const next = STEPS[i + 1];
  return (
    <div class="step-foot">
      {prev ? (
        <button type="button" class="btn btn-ghost" onClick={() => go(prev)}>
          <Ico as={ChevronLeft} size={18} class="flip" />
          {t.back}
        </button>
      ) : <span />}
      {next && (
        <button type="button" class="btn btn-primary btn-next" onClick={() => go(next)}>
          {fmt(t.nextStep, { step: stepTitle(t, next) })}
          <Ico as={ChevronRight} size={18} class="flip" />
        </button>
      )}
    </div>
  );
}
