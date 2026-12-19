import ExcelJS from 'exceljs';
import type { Ctx } from '../ui/common';
import { fmt } from '../i18n/strings';
import { chainName } from '../ui/names';

const INPUT = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3EEF3' } } as const;
const HEAD = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4733' } } as const;
const TRY_FMT = '#,##0 "TRY"';

function header(ws: ExcelJS.Worksheet, cols: { header: string; width: number }[]) {
  ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
  const row = ws.getRow(1);
  row.eachCell((c) => {
    c.fill = HEAD;
    c.font = { bold: true, color: { argb: 'FFF5F7F5' } };
  });
  ws.views = [{ state: 'frozen', ySplit: 1, rightToLeft: ws.views?.[0]?.rightToLeft ?? false }];
}

export async function buildXlsx(ctx: Ctx): Promise<Blob> {
  const { t, state, budget: b, lang, rates, data: DATA } = ctx;
  const city = DATA.city.names[lang];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Düzce cost of living';
  wb.created = new Date();
  const rtl = lang === 'ar';
  const sheet = (name: string) => wb.addWorksheet(name.slice(0, 31), { views: [{ rightToLeft: rtl }] });

  const summary = sheet(t.sheetSummary);
  const household = sheet(t.sheetHousehold);
  const food = sheet(t.sheetFood);
  const housing = sheet(t.sheetRent);
  const furn = sheet(t.sheetFurniture);
  const fx = sheet(t.sheetFx);
  const sources = sheet(t.sheetSources);

  /* FX: display currency rate as an input cell */
  header(fx, [{ header: t.currency, width: 16 }, { header: 'TRY / 1 unit', width: 16 }, { header: t.source, width: 50 }]);
  const cur = state.currency;
  fx.addRow([cur, cur === 'TRY' ? 1 : rates[cur], `${ctx.rateInfo.source} ${ctx.rateInfo.date}`]);
  fx.getCell('B2').fill = INPUT;
  for (const c of ['USD', 'EUR', 'GBP', 'SAR', 'AED', 'EGP']) if (c !== cur && rates[c]) fx.addRow([c, rates[c], `${ctx.rateInfo.source} ${ctx.rateInfo.date}`]);
  const RATE = `'${fx.name}'!$B$2`;

  /* Household */
  header(household, [{ header: t.name, width: 22 }, { header: t.age, width: 8 }, { header: t.sex, width: 10 }, { header: t.school, width: 18 }, { header: t.childcare, width: 22 }, { header: t.commute, width: 22 }]);
  state.members.forEach((m, i) =>
    household.addRow([
      m.name || `${t.name} ${i + 1}`,
      m.age,
      m.sex === 'm' ? t.male : t.female,
      m.age >= 6 && m.age <= 18 ? ({ none: t.schoolNone, state: t.schoolState, private: t.schoolPrivate })[m.school ?? 'state'] : '',
      m.age <= 5 ? ({ none: t.childcareNone, kres: t.childcareKres })[m.childcare ?? 'none'] : '',
      m.commute ? '✓' : '',
    ]),
  );

  /* Food basket: qty × unit price (inputs) = cost */
  header(food, [
    { header: t.item, width: 28 }, { header: t.quantity, width: 11 }, { header: t.unit, width: 8 },
    { header: `${t.unitPrice} (${t.low})`, width: 14 }, { header: `${t.unitPrice} (${t.typical})`, width: 14 }, { header: `${t.unitPrice} (${t.high})`, width: 14 },
    { header: `${t.cost} (${t.low})`, width: 14 }, { header: `${t.cost} (${t.typical})`, width: 14 }, { header: `${t.cost} (${t.high})`, width: 14 },
    { header: t.source, width: 26 },
  ]);
  const names = Object.fromEntries(DATA.basket.map((i) => [i.id, i.names[lang]]));
  const foodRows: { row: number; hygiene: boolean }[] = [];
  b.basket.forEach((l) => {
    const r = food.addRow([names[l.id], l.qty, t.units[l.unit as 'kg'], l.unitPrice.low, l.unitPrice.mid, l.unitPrice.high]);
    const n = r.number;
    r.getCell(2).numFmt = '0.00'; // full precision kept so the sheet total equals the app's
    r.getCell(7).value = { formula: `B${n}*D${n}` };
    r.getCell(8).value = { formula: `B${n}*E${n}` };
    r.getCell(9).value = { formula: `B${n}*F${n}` };
    r.getCell(10).value = l.source === 'override' ? t.editPrice : l.chainUsed ? chainName(l.chainUsed) : l.source === 'missing' ? t.noPrice : t.chainAll;
    for (const c of [2, 4, 5, 6]) r.getCell(c).fill = INPUT;
    for (const c of [4, 5, 6, 7, 8, 9]) r.getCell(c).numFmt = '#,##0.00';
    foodRows.push({ row: n, hygiene: l.group === 'hygiene' || l.group === 'baby' });
  });
  const sumIf = (col: string, hygiene: boolean) => foodRows.filter((f) => f.hygiene === hygiene).map((f) => `'${food.name}'!${col}${f.row}`).join('+') || '0';

  /* Housing */
  header(housing, [{ header: t.stepHousing, width: 34 }, { header: t.value, width: 22 }]);
  const r = b.rent;
  housing.addRow([t.district, r.district === 'all' ? t.districtAll : r.district]);
  housing.addRow([t.rooms, `${r.rooms} (${fmt(t.m2, { m2: r.m2 })})`]);
  housing.addRow([`${t.cat.housing} (${t.low})`, r.monthly.low]);
  housing.addRow([`${t.cat.housing} (${t.typical})`, r.monthly.mid]);
  housing.addRow([`${t.cat.housing} (${t.high})`, r.monthly.high]);
  housing.addRow([t.aidat, r.aidat]);
  housing.addRow([t.deposit, state.housing.mode === 'rent' ? state.housing.depositMonths : 0]);
  housing.addRow([t.agentFee, state.housing.mode === 'rent' && state.housing.agentFee ? 1 : 0]);
  housing.addRow([t.increase, r.increasePct / 100]);
  housing.addRow([t.nextYear, { formula: 'B5*(1+B10)' }]);
  housing.addRow([t.source, fmt(t.basis[r.basis], { n: r.n })]);
  for (const n of [4, 5, 6, 7, 8, 9, 10]) housing.getCell(`B${n}`).fill = INPUT;
  for (const n of [4, 5, 6, 7, 11]) housing.getCell(`B${n}`).numFmt = TRY_FMT;
  housing.getCell('B10').numFmt = '0.0%';

  /* Furniture */
  header(furn, [{ header: t.item, width: 30 }, { header: t.qty, width: 7 }, { header: t.tierBudget, width: 13 }, { header: t.tierMid, width: 13 }, { header: t.tierPremium, width: 13 }, { header: `${t.cost} (${t.tierBudget})`, width: 15 }, { header: `${t.cost} (${t.tierMid})`, width: 15 }, { header: `${t.cost} (${t.tierPremium})`, width: 15 }, { header: `${t.cost} (${t.tierUsed})`, width: 15 }]);
  const fnames = Object.fromEntries(DATA.furnitureItems.map((i) => [i.id, i.names[lang]]));
  const furnRows: number[] = [];
  const overridden = new Map<number, boolean>();
  b.furniture.lines.filter((l) => l.qty > 0).forEach((l) => {
    const row = furn.addRow([fnames[l.id], l.included ? l.qty : 0, l.unitPrice.low, l.unitPrice.mid, l.unitPrice.high]);
    overridden.set(row.number, l.source === 'override');
    const n = row.number;
    row.getCell(6).value = { formula: `B${n}*C${n}` };
    row.getCell(7).value = { formula: `B${n}*D${n}` };
    row.getCell(8).value = { formula: `B${n}*E${n}` };
    for (const c of [2, 3, 4, 5]) row.getCell(c).fill = INPUT;
    for (const c of [3, 4, 5, 6, 7, 8]) row.getCell(c).numFmt = TRY_FMT;
    furnRows.push(n);
  });
  const last = furnRows.length ? furnRows[furnRows.length - 1] : 1;
  const furnSum = (col: string) => (furnRows.length ? { formula: `SUM(${col}2:${col}${last})` } : 0);
  const totRow = furn.addRow([t.upFurniture, '', '', '', '', furnSum('F'), furnSum('G'), furnSum('H'), furnSum('I')]);
  const tierCol = ({ budget: 'F', mid: 'G', premium: 'H', used: 'I' } as const)[state.furniture.tier];
  totRow.font = { bold: true };
  for (const c of [6, 7, 8, 9]) totRow.getCell(c).numFmt = TRY_FMT;
  const spread = furn.addRow([t.spread, state.furniture.enabled ? state.furniture.spreadMonths : 0]);
  spread.getCell(2).fill = INPUT;
  // Second-hand = a share of standard (an assumption the user can change here); typed prices are kept as they are.
  const used = furn.addRow([t.usedPct, state.furniture.usedPct / 100]);
  used.getCell(2).fill = INPUT;
  used.getCell(2).numFmt = '0%';
  for (const n of furnRows) {
    furn.getRow(n).getCell(9).value = { formula: overridden.get(n) ? `G${n}` : `G${n}*$B$${used.number}` };
    furn.getRow(n).getCell(9).numFmt = TRY_FMT;
  }
  const FT = totRow.number;
  const SP = spread.number;
  const furnMonthly = (col: string) => `IF('${furn.name}'!B${SP}>0,'${furn.name}'!${col}${FT}/'${furn.name}'!B${SP},0)`;

  /* Summary: live formulas */
  header(summary, [{ header: t.category, width: 30 }, { header: `${t.low} (TRY)`, width: 15 }, { header: `${t.typical} (TRY)`, width: 15 }, { header: `${t.high} (TRY)`, width: 15 }, { header: `${t.typical} (${cur})`, width: 15 }, { header: t.source, width: 40 }]);
  const fixed = (key: string, rng: { low: number; mid: number; high: number }) => [rng.low, rng.mid, rng.high];
  const rows: { label: string; v: (string | number | { formula: string })[]; note: string; input?: boolean }[] = [];
  for (const c of b.categories) {
    let v: (number | { formula: string })[];
    let note = '';
    let input = false;
    if (c.key === 'food') { v = ['G', 'H', 'I'].map((col) => ({ formula: sumIf(col, false) })); note = t.sheetFood; }
    else if (c.key === 'hygiene') { v = ['G', 'H', 'I'].map((col) => ({ formula: sumIf(col, true) })); note = t.sheetFood; }
    else if (c.key === 'housing') { v = [`'${housing.name}'!B4+'${housing.name}'!B7`, `'${housing.name}'!B5+'${housing.name}'!B7`, `'${housing.name}'!B6+'${housing.name}'!B7`].map((f) => ({ formula: f })); note = t.sheetRent; }
    else if (c.key === 'furniture') { v = [tierCol, tierCol, tierCol].map((col) => ({ formula: furnMonthly(col) })); note = t.sheetFurniture; }
    else { v = fixed(c.key, c.range); input = true; note = c.note === 'unsourced' ? t.unsourced : ''; }
    rows.push({ label: t.cat[c.key], v, note, input });
  }
  rows.forEach((row) => {
    const added = summary.addRow([row.label, ...row.v]);
    const n = added.number;
    added.getCell(5).value = { formula: `C${n}/${RATE}` };
    added.getCell(6).value = row.note;
    for (const c of [2, 3, 4]) {
      added.getCell(c).numFmt = TRY_FMT;
      if (row.input) added.getCell(c).fill = INPUT;
    }
    added.getCell(5).numFmt = '#,##0.00';
  });
  const lastCat = 1 + rows.length;
  const total = summary.addRow([t.receiptTitle, { formula: `SUM(B2:B${lastCat})` }, { formula: `SUM(C2:C${lastCat})` }, { formula: `SUM(D2:D${lastCat})` }, { formula: `C${lastCat + 1}/${RATE}` }]);
  total.font = { bold: true };
  const tn = total.number;
  summary.addRow([t.perYear, { formula: `B${tn}*12` }, { formula: `C${tn}*12` }, { formula: `D${tn}*12` }, { formula: `E${tn}*12` }]);
  summary.addRow([t.perPerson, { formula: `B${tn}/${Math.max(1, state.members.length)}` }, { formula: `C${tn}/${Math.max(1, state.members.length)}` }, { formula: `D${tn}/${Math.max(1, state.members.length)}` }, { formula: `E${tn}/${Math.max(1, state.members.length)}` }]);
  for (let n = tn; n <= tn + 2; n++) {
    for (const c of [2, 3, 4]) summary.getCell(n, c).numFmt = TRY_FMT;
    summary.getCell(n, 5).numFmt = '#,##0.00';
  }
  summary.addRow([]);
  const up = summary.addRow([t.upfront]);
  up.font = { bold: true };
  const dep = summary.addRow([t.upDeposit, '', { formula: `'${housing.name}'!B5*'${housing.name}'!B8` }]);
  const ag = summary.addRow([t.upAgent, '', { formula: `'${housing.name}'!B5*1.2*'${housing.name}'!B9` }]);
  const fu = summary.addRow([t.upFurniture, '', state.furniture.enabled ? { formula: `'${furn.name}'!${tierCol}${FT}` } : 0]);
  const ut = summary.addRow([t.upTotal, '', { formula: `C${dep.number}+C${ag.number}+C${fu.number}` }, '', { formula: `C${dep.number + 3}/${RATE}` }]);
  ut.font = { bold: true };
  for (const r2 of [dep, ag, fu, ut]) r2.getCell(3).numFmt = TRY_FMT;
  summary.addRow([]);
  summary.addRow([t.editableNote]).getCell(1).fill = INPUT;
  if (b.missing.length) summary.addRow([fmt(t.missingNote, { list: b.missing.map((k) => t.cat[k]).join(lang === 'ar' ? '، ' : ', ') })]);
  if (state.notes) summary.addRow([`${t.notes}: ${state.notes}`]);

  /* Sources */
  header(sources, [{ header: t.source, width: 60 }, { header: t.value, width: 24 }, { header: t.date, width: 22 }, { header: t.status, width: 14 }, { header: 'URL', width: 60 }]);
  sources.addRow([`${DATA.food.city.source.name}, ${city}`, DATA.food.city.label, DATA.food.city.fetched_at, 'live', DATA.food.city.source.url]);
  sources.addRow([`${DATA.rent.source.name}, ${city}`, `${DATA.rent.listings} listings`, DATA.rent.fetched_at, 'live', DATA.rent.source.url]);
  for (const s of Object.values(DATA.furniture.sellers ?? {})) sources.addRow([s.name, t.sheetFurniture, DATA.furniture.fetched_at, 'live', s.url]);
  for (const s of DATA.fx.sources) sources.addRow([s.name, '', s.date ?? '', 'live', s.url]);
  for (const [k, v] of [...Object.entries(DATA.utilities.items), ...Object.entries(DATA.benchmarks.items)]) sources.addRow([`${k}: ${v.source ?? '—'}`, v.value == null ? '—' : `${v.value} ${v.unit}`, v.date ?? '', v.fallback ? 'national fallback' : v.status, v.url ?? '']);
  const sh = DATA.benchmarks.shares;
  if (sh) sources.addRow([sh.source, Object.entries(sh.groups).map(([g, v]) => `${g} ${v}%`).join(', '), sh.year, sh.status, sh.url]);
  sources.addRow([]);
  for (const a of t.assumptionList) sources.addRow([a]);
  sources.addRow([t.disclaimer]);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
