import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../common';

/** Jump links to each step, with that step's monthly amount; the step in view is marked. */
export function StepNav() {
  const { t, budget, money } = useApp();
  const cat = (k: string) => budget.categories.find((c) => c.key === k)?.range.mid ?? 0;
  const steps = [
    { id: 'household', label: t.stepWhere, amount: null },
    { id: 'food', label: t.stepFood, amount: cat('food') + cat('hygiene') },
    { id: 'housing', label: t.stepHousing, amount: cat('housing') },
    { id: 'bills', label: t.stepBills, amount: cat('utilities') + cat('communication') + cat('transport') },
    { id: 'school', label: t.stepSchool, amount: cat('education') + cat('childcare') },
    { id: 'other', label: t.stepOther, amount: ['health', 'clothing', 'personal', 'leisure', 'restaurants', 'misc'].reduce((s, k) => s + cat(k), 0) },
    { id: 'furniture', label: t.stepFurniture, amount: budget.upfront.furniture || null },
  ];
  const [active, setActive] = useState('household');
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    for (const s of steps) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <nav class="stepnav" aria-label={t.onThisPage}>
      <ol>
        {steps.map((s, i) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={active === s.id ? 'step' : undefined}>
              <span class="stepnav-n" aria-hidden="true">{i + 1}</span>
              <span class="stepnav-label">{s.label}</span>
              {s.amount != null && s.amount > 0.5 && <span class="stepnav-amt">{money(s.amount)}</span>}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
