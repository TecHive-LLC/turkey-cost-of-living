import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';

const total = (page: Page) => page.locator('.receipt .total').innerText();

test.beforeEach(async ({ page }) => {
  // Keep totals deterministic: no live FX during tests (falls back to bundled TCMB rates).
  await page.route('https://open.er-api.com/**', (r) => r.abort());
});

test('household, language, currency, exports, import and share link', async ({ page, browser }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Türkiye cost of living');
  await expect(page.locator('.receipt .total')).toBeVisible();
  const before = await total(page);

  // build a household: add a baby -> diapers and costs go up
  await page.getByRole('button', { name: 'Add baby' }).click();
  await expect(page.locator('.member')).toHaveCount(5);
  await expect.poll(() => total(page)).not.toBe(before);

  // fill an unsourced category -> the "not yet included" note shrinks
  await page.getByLabel('Clothing and shoes (TRY / Per month)').fill('2500');
  await expect(page.locator('.receipt .missing')).not.toContainText('Clothing');

  // Arabic switches direction
  await page.getByLabel('Language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('h1')).toHaveText('تكلفة المعيشة في تركيا');

  // Currency
  await page.locator('.masthead select').nth(1).selectOption('USD');
  await expect(page.locator('.receipt .total')).toContainText('US$');
  await page.locator('.masthead select').nth(0).selectOption('en');
  await page.locator('.masthead select').nth(1).selectOption('TRY');
  const tryTotal = await total(page);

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
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('.member')).toHaveCount(4);
  await page.getByTestId('import-input').setInputFiles(jsonPath!);
  await expect(page.locator('.member')).toHaveCount(5);
  await expect(page.locator('.msg-ok')).toContainText('Calculation loaded');
  expect(await total(page)).toBe(tryTotal);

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
  await expect(p2.locator('.member')).toHaveCount(5);
  expect(await total(p2)).toBe(tryTotal);
  // edit, reload: the edit survives (the link snapshot must not win over the autosave)
  await p2.getByRole('button', { name: 'Add adult' }).click();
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

test('phones: total bar at the bottom, summary after the steps, no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.mobile-total')).toBeVisible();
  const receipt = await page.locator('.receipt').boundingBox();
  const steps = await page.locator('.steps').boundingBox();
  expect(receipt!.y).toBeGreaterThan(steps!.y);
  await page.locator('.mobile-total a').click();
  await expect(page).toHaveURL(/#receipt$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('switching city changes rent and totals; the city goes into the share link', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.rent-figure .big')).not.toHaveText('—');
  const duzceRent = await page.locator('.rent-figure .big').innerText();
  await page.getByLabel('City', { exact: true }).selectOption('istanbul');
  await expect(page.locator('.receipt-place')).toContainText('Istanbul');
  await expect.poll(() => page.locator('.rent-figure .big').innerText()).not.toBe(duzceRent);
  await expect(page.locator('#food')).toContainText('Istanbul stores');
  await page.reload();
  await expect(page.getByLabel('City', { exact: true })).toHaveValue('istanbul');
});

test('furniture: second-hand tier lowers the setup cost; Check prices links to real products and searches', async ({ page }) => {
  await page.goto('/');
  const amount = () => page.locator('#furniture .step-sum strong').innerText();
  const mid = await amount();
  await page.getByLabel('Quality').selectOption('used');
  await expect.poll(amount).not.toBe(mid);
  await expect(page.locator('#furniture')).toContainText('assumption');
  await page.locator('#furniture details.items > summary').click();
  const check = page.locator('#furniture details.check').first();
  await check.locator('summary').click();
  const hrefs = await check.locator('a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs.length).toBeGreaterThan(8);
  expect(hrefs.every((h) => h.startsWith('https://'))).toBe(true);
  expect(hrefs.some((h) => h.includes('ikea.com.tr/arama'))).toBe(true);
  expect(hrefs.some((h) => h.includes('sahibinden.com') && h.includes('address_city=81'))).toBe(true);
});

test('a JSON file saved by the old Düzce version still opens', async ({ page }, info) => {
  await page.goto('/');
  const file = info.outputPath('old.json');
  const old = { app: 'duzce-cost-of-living', version: 1, state: { v: 1, title: 'Old file', lang: 'en', currency: 'TRY', members: [{ id: 'a', name: '', age: 40, sex: 'f' }], food: { region: 'duzce', chain: 'all', overrides: {} } } };
  await (await import('node:fs/promises')).writeFile(file, JSON.stringify(old));
  await page.getByTestId('import-input').setInputFiles(file);
  await expect(page.locator('.member')).toHaveCount(1);
  await expect(page.getByLabel('City', { exact: true })).toHaveValue('duzce');
  await expect(page.locator('.receipt-place')).toContainText('Old file');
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
