import { render } from 'preact';
import { SharedPage } from './shared-page';
import '../styles.css';

render(
  <SharedPage page="method" lead={(t) => t.methodLead}>
    {({ t }) => (
      <article class="prose">
        {([['mFoodH', 'mFood'], ['mRentH', 'mRent'], ['mBillsH', 'mBills'], ['mFurnH', 'mFurn'], ['mGapsH', 'mGaps']] as const).map(([h, p]) => (
          <section key={h}>
            <h2>{t[h]}</h2>
            <p>{t[p]}</p>
          </section>
        ))}
        <section>
          <h2>{t.assumptions}</h2>
          <ul>{t.assumptionList.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
        <p class="disclaimer">{t.disclaimer}</p>
      </article>
    )}
  </SharedPage>,
  document.getElementById('app')!,
);
