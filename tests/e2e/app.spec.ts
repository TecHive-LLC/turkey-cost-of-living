import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';

/** The total as announced to screen readers (the visible one counts up). */
const total = (page: Page) => page.locator('.receipt p[aria-live]').textContent();
const step = (page: Page, name: string | RegExp) => page.locator('.progress').getByRole('link', { name }).click();

test.beforeEach(async ({ page }) => {
  // Keep totals deterministic: no live FX during tests (falls back to bundled TCMB rates).
  await page.route('https://open.er-api.com/**', (r) => r.abort());
});

test('household, language, currency, exports, import and share link', async ({ page, browser }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Türkiye cost of living');
  await expect(page.locator('.receipt .total')).toBeVisible();
  await expect(page).toHaveURL(/#step=where$/);
  const before = await total(page);

  // build a household: add a baby -> diapers and costs go up
  await page.getByRole('button', { name: 'Add baby' }).click();
  await expect(page.locator('.member')).toHaveCount(5);
  await expect.poll(() => total(page)).not.toBe(before);

  // fill an unsourced category -> the "not yet included" note shrinks
  await step(page, /Other spending/);
  await page.getByLabel('Clothing and shoes (a month)').fill('2500');
  await expect(page.locator('.receipt .missing')).not.toContainText('Clothing');

  // Arabic switches direction
  await page.getByRole('button', { name: /^Language/ }).click();
  await page.getByRole('option', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('h1')).toHaveText('تكلفة المعيشة في تركيا');

  // Currency
  // Currency, by keyboard: open, go down to USD, choose
  const cur = page.locator('.picker-btn').nth(1);
  await cur.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeFocused();
  await page.keyboard.press('u');
  await page.keyboard.press('Enter');
  await expect(cur).toBeFocused();
  await expect(cur.locator('.cur-badge')).toHaveText('$');
  await expect.poll(() => total(page)).toContain('US$');
  await page.locator('.picker-btn').nth(0).click();
  await page.getByRole('option', { name: 'English' }).click();
  await page.locator('.picker-btn').nth(1).click();
  await page.getByRole('option', { name: /^TRY/ }).click();
  const tryTotal = await total(page);

  await step(page, /Your results/);

  // JSON export
  const [jsonDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JSON' }).click()]);
  const jsonPath = await jsonDl.path();
  const saved = JSON.parse(await readFile(jsonPath!, 'utf8'));
  expect(saved.app).toBe('turkey-cost-of-living');
  expect(saved.state.city).toBe('duzce');
  expect(saved.state.members).toHaveLength(5);

  // Excel export opens and has formulas
  const [xDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Excel workbook' }).click()]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await readFile((await xDl.path())!));
  expect(wb.worksheets.map((w) => w.name)).toEqual(['Summary', 'Household', 'Food basket', 'Housing', 'Home setup', 'Exchange rates', 'Sources']);
  const summary = wb.getWorksheet('Summary')!;
  const formulas: string[] = [];
  summary.eachRow((row) => row.eachCell((c) => { if (typeof c.value === 'object' && c.value && 'formula' in c.value) formulas.push(String(c.value.formula)); }));
  expect(formulas.some((f) => f.startsWith('SUM('))).toBe(true);

  // PDF export
  const [pDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF report' }).click()]);
  const pdf = await readFile((await pDl.path())!);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(20_000);

  // Reset, then import the JSON -> same total again
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Yes, clear everything' }).click();
  await expect(page).toHaveURL(/#step=where$/);
  await expect(page.locator('.member')).toHaveCount(4);
  await step(page, /Your results/);
  await page.getByTestId('import-input').setInputFiles(jsonPath!);
  await expect(page.locator('.msg-ok')).toContainText('Calculation loaded');
  expect(await total(page)).toBe(tryTotal);
  await step(page, /Where and who/);
  await expect(page.locator('.member')).toHaveCount(5);
  await step(page, /Your results/);

  // Share link opens the same calculation in a fresh browser
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy share link' }).click();
  await expect(page.locator('.msg-ok')).toContainText('Link copied');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toContain('#s=');
  expect(page.url()).not.toContain('#s='); // a reload must continue from the autosave, not the link
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.route('https://open.er-api.com/**', (r) => r.abort());
  await p2.goto(url);
  await step(p2, /Where and who/);
  await expect(p2.locator('.member')).toHaveCount(5);
  expect(await total(p2)).toBe(tryTotal);
  // edit, reload: the edit survives (the link snapshot must not win over the autosave)
  await p2.getByRole('button', { name: 'Add adult' }).click();
  await expect(p2.locator('.member')).toHaveCount(6);
  await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem('tcol:state:v2') ?? '{}').members?.length)).toBe(6);
  await p2.reload();
  await expect(p2.locator('.member')).toHaveCount(6);
  await other.close();
});

test('a broken share link starts fresh with a message', async ({ page }) => {
  await page.goto('/#s=not-a-real-link');
  await expect(page.getByRole('alert')).toContainText('could not be read');
  expect(page.url()).not.toContain('#s=');
  await expect(page.locator('.member')).toHaveCount(4);
});

test('steps: Next and Back, progress links, the browser Back button, focus on the heading', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Next: Food/ }).click();
  await expect(page).toHaveURL(/#step=food$/);
  await expect(page.locator('#step-h')).toBeFocused();
  await expect(page.locator('#step-h')).toHaveText('Food and groceries');
  await page.getByRole('button', { name: /^Next: Housing/ }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('#step-h')).toHaveText('Food and groceries');
  await step(page, /Setting up the home/);
  await expect(page.locator('.progress [aria-current="step"]')).toContainText('Setting up the home');
  await page.goBack();
  await expect(page.locator('#step-h')).toHaveText('Food and groceries');
  // the bar stays at the top after scrolling
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => (await page.locator('.masthead').boundingBox())!.y).toBe(0);
  // a reload reopens the same step
  await page.reload();
  await expect(page.locator('#step-h')).toHaveText('Food and groceries');
});

test('review fixes: skip link keeps the step; arrow keys update the number; the list stays open; Tab keeps a typed city', async ({ page }) => {
  await page.goto('/#step=food');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#step-h')).toHaveText('Food and groceries');

  await step(page, /Where and who/);
  const age = page.locator('.member .stepper input').first();
  const start = Number(await age.inputValue());
  await age.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(age).toHaveValue(String(start + 2));

  const city = page.getByRole('combobox', { name: 'City' });
  await city.click();
  await city.fill('trab');
  await page.keyboard.press('Tab');
  await expect(city).toHaveValue('Trabzon');

  await step(page, /Food/);
  const items = page.locator('details.items');
  await items.locator('summary').click();
  const price = items.locator('.money-control input').first();
  await price.fill('15');
  await price.fill('');
  await expect(items).toHaveAttribute('open', '');
});

test('quantities: a food quantity changes the total and resets; a furniture piece can be added', async ({ page }) => {
  await page.goto('/#step=food');
  await page.locator('details.items > summary').click();
  const before = await total(page);
  await page.getByRole('button', { name: /^More: Per month: Rice/ }).click();
  await expect.poll(() => total(page)).not.toBe(before);
  await expect(page.getByText(/Estimate for your household/)).toBeVisible();
  await page.getByRole('button', { name: /^Back to the household estimate: Per month: Rice/ }).click();
  await expect.poll(() => total(page)).toBe(before);

  await step(page, /Setting up the home/);
  const amount = () => page.locator('.step-furniture .step-sum strong').innerText();
  const start = await amount();
  await page.locator('details.items > summary').click();
  await page.getByText(/Also show \d+ items not counted/).click();
  await page.getByRole('button', { name: 'More: Qty: Baby cot' }).click();
  await expect.poll(amount).not.toBe(start);
});

test('phones: total bar at the bottom, results from the bar, no sideways scrolling, menu button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.mobile-total')).toBeVisible();
  await expect(page.locator('.nav')).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('link', { name: 'Compare cities' })).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.locator('.mobile-total button').click();
  await expect(page).toHaveURL(/#step=results$/);
  await expect(page.locator('.receipt-full')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('switching city changes rent and totals; the city survives a reload', async ({ page }) => {
  await page.goto('/#step=housing');
  await expect(page.locator('.feature-figure .big')).not.toHaveText('—');
  const duzceRent = await page.locator('.feature-figure .big').innerText();
  await step(page, /Where and who/);
  const city = page.getByRole('combobox', { name: 'City' });
  await city.click();
  await city.fill('istan');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(city).toHaveValue('Istanbul');
  await expect(page.locator('.receipt-place')).toContainText('Istanbul');
  await step(page, /Housing/);
  await expect.poll(() => page.locator('.feature-figure .big').innerText()).not.toBe(duzceRent);
  await page.reload();
  await step(page, /Where and who/);
  await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('Istanbul');
});

test('furniture: second-hand tier lowers the setup cost; Check prices links to real products and searches', async ({ page }) => {
  await page.goto('/#step=furniture');
  const amount = () => page.locator('.step-furniture .step-sum strong').innerText();
  const mid = await amount();
  await page.getByRole('radio', { name: 'Second-hand' }).check();
  await expect.poll(amount).not.toBe(mid);
  await expect(page.locator('.step-furniture')).toContainText('assumption');
  await page.locator('.step-furniture details.items > summary').click();
  const check = page.locator('.step-furniture details.check').first();
  await check.locator('summary').click();
  const hrefs = await check.locator('a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs.length).toBeGreaterThan(8);
  expect(hrefs.every((h) => h.startsWith('https://'))).toBe(true);
  expect(hrefs.some((h) => h.includes('ikea.com.tr/arama'))).toBe(true);
  expect(hrefs.some((h) => h.includes('sahibinden.com') && h.includes('address_city=81'))).toBe(true);
});

test('a JSON file saved by the old Düzce version still opens', async ({ page }, info) => {
  await page.goto('/#step=results');
  const file = info.outputPath('old.json');
  const old = { app: 'duzce-cost-of-living', version: 1, state: { v: 1, title: 'Old file', lang: 'en', currency: 'TRY', members: [{ id: 'a', name: '', age: 40, sex: 'f' }], food: { region: 'duzce', chain: 'all', overrides: {} } } };
  await (await import('node:fs/promises')).writeFile(file, JSON.stringify(old));
  await page.getByTestId('import-input').setInputFiles(file);
  await expect(page.locator('.receipt-place')).toContainText('Old file');
  await step(page, /Where and who/);
  await expect(page.locator('.member')).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'City' })).toHaveValue('Düzce');
});

test('reduced motion: steps switch without animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: /^Next: Food/ }).click();
  const anim = await page.locator('.step-stage').evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('none');
});

for (const lang of ['en', 'tr', 'ar'] as const) {
  test(`every page loads in ${lang}`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('tcol:prefs', JSON.stringify({ lang: l, currency: 'TRY' })), lang);
    for (const path of ['/', '/prices.html', '/sources.html', '/method.html']) {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('.nav a[aria-current="page"]')).toHaveCount(1);
      await expect(page.locator('.load-msg[role="alert"]')).toHaveCount(0);
      expect(errors).toEqual([]);
    }
    await page.goto('/prices.html');
    await expect(page.locator('.compare-table tbody tr')).toHaveCount(20);
  });
}
