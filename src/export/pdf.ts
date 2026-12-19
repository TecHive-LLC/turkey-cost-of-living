import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { Ctx } from '../ui/common';
import { chosenCost } from '../engine/furniture';
import { fmt } from '../i18n/strings';
import { fmtDate } from '../ui/common';
import { chainName } from '../ui/names';
import { disableJsPdfTextHooks, visual } from './rtl';

async function fontB64(file: string): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
  if (!res.ok) throw new Error(`font ${file}: HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

async function addFonts(doc: jsPDF, rtl: boolean) {
  // Vazirmatn covers Arabic and Turkish Latin in one font, so mixed lines need no font switching.
  const family = rtl ? 'Vazirmatn' : 'NotoSans';
  const files = rtl ? ['Vazirmatn-Regular.ttf', 'Vazirmatn-Bold.ttf'] : ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf'];
  const [reg, bold] = await Promise.all(files.map(fontB64));
  doc.addFileToVFS(files[0], reg);
  doc.addFont(files[0], family, 'normal');
  doc.addFileToVFS(files[1], bold);
  doc.addFont(files[1], family, 'bold');
  doc.setFont(family, 'normal');
  return family;
}

const FOREST: [number, number, number] = [31, 71, 51];
const HAZEL: [number, number, number] = [139, 90, 43];
const INK2: [number, number, number] = [74, 86, 79];

/** The app's mark (house roof over a till receipt), drawn as vectors: same shapes as public/logo.svg. */
function drawLogo(doc: jsPDF, x: number, y: number, size: number) {
  const k = size / 32;
  const X = (v: number) => x + v * k;
  const Y = (v: number) => y + v * k;
  doc.setFillColor(245, 247, 245);
  doc.roundedRect(x - 2, y - 2, size + 4, size + 4, 9 * k, 9 * k, 'F');
  doc.setFillColor(...FOREST);
  doc.roundedRect(x, y, size, size, 8 * k, 8 * k, 'F');
  doc.setDrawColor(245, 247, 245);
  doc.setLineWidth(2.4 * k);
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.lines([[9.5 * k, -8 * k], [9.5 * k, 8 * k]], X(6.5), Y(14.5), [1, 1], 'S');
  // receipt with a zig-zag torn bottom edge
  const zig: [number, number][] = [[12 * k, 0], [0, 12.5 * k]];
  for (let i = 0; i < 6; i++) zig.push([-2 * k, i % 2 ? 1.4 * k : -1.4 * k]);
  doc.setFillColor(245, 247, 245);
  doc.lines(zig, X(10), Y(13.5), [1, 1], 'F', true);
  doc.setLineWidth(1.6 * k);
  doc.setDrawColor(157, 180, 166);
  doc.line(X(12.6), Y(17.2), X(19.4), Y(17.2));
  doc.setLineWidth(2 * k);
  doc.setDrawColor(176, 122, 69);
  doc.line(X(12.6), Y(21), X(19.4), Y(21));
  doc.setLineCap('butt');
  doc.setLineWidth(0.2);
}

export async function buildPdf(ctx: Ctx): Promise<Blob> {
  const { t, state, budget: b, money, lang, data: DATA } = ctx;
  const city = DATA.city.names[lang];
  const rtl = lang === 'ar';
  disableJsPdfTextHooks();
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const family = await addFonts(doc, rtl);
  // Arabic: wrap in logical order, then hand jsPDF shaped visual-order lines and align right ourselves.
  const text = (s: string | string[], x: number, y: number) => doc.text(Array.isArray(s) ? s.map(visual) : visual(s), x, y, { align });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const x0 = rtl ? W - M : M;
  const align = rtl ? 'right' : 'left';
  const cols = <T,>(row: T[]) => (rtl ? [...row].reverse() : row);
  const tableStyles = {
    styles: { font: family, fontSize: 9, cellPadding: 4, halign: align as 'left' | 'right', textColor: [23, 32, 27] as [number, number, number] },
    headStyles: { fillColor: FOREST, textColor: [245, 247, 245] as [number, number, number], fontStyle: 'bold' as const, halign: align as 'left' | 'right' },
    alternateRowStyles: { fillColor: [245, 247, 245] as [number, number, number] },
    margin: { left: M, right: M },
    willDrawCell: (d: { cell: { text: string[] } }) => {
      d.cell.text = d.cell.text.map(visual);
    },
  };
  let y = M;

  // Title block
  doc.setFillColor(...FOREST);
  doc.rect(0, 0, W, 86, 'F');
  doc.setTextColor(245, 247, 245);
  doc.setFont(family, 'bold');
  doc.setFontSize(20);
  text(state.title || t.reportTitle, x0, 44);
  doc.setFont(family, 'normal');
  doc.setFontSize(10);
  text(`${t.appTitle} · ${city} · ${fmt(t.householdOf, { n: state.members.length })} · ${fmt(t.generated, { date: fmtDate(new Date().toISOString(), lang) })}`, x0, 66);
  drawLogo(doc, rtl ? M : W - M - 38, 24, 38);
  y = 118;

  // Big total
  doc.setTextColor(...INK2);
  doc.setFontSize(10);
  text(t.receiptTitle, x0, y);
  doc.setTextColor(...FOREST);
  doc.setFont(family, 'bold');
  doc.setFontSize(28);
  text(money(b.monthly.mid), x0, y + 30);
  doc.setFont(family, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...INK2);
  text(`${t.low} ${money(b.monthly.low)}   ${t.high} ${money(b.monthly.high)}   ${t.perYear} ${money(b.yearly.mid)}   ${t.perPerson} ${money(b.perPerson.mid)}`, x0, y + 50);
  y += 72;
  if (state.currency !== 'TRY') {
    const r = ctx.rates[state.currency];
    text(fmt(t.rateNote, { cur: state.currency, rate: r?.toFixed(4) ?? '—', source: ctx.rateInfo.source, date: ctx.rateInfo.date }), x0, y);
    y += 16;
  }

  // Category table with bars
  const shown = b.categories.filter((c) => c.range.mid > 0.5);
  const max = Math.max(1, ...shown.map((c) => c.range.mid));
  autoTable(doc, {
    ...tableStyles,
    startY: y,
    head: [cols([t.category, t.low, t.typical, t.high, ''])],
    body: [
      ...shown.map((c) => cols([t.cat[c.key], money(c.range.low), money(c.range.mid), money(c.range.high), ''])),
      cols([t.receiptTitle, money(b.monthly.low), money(b.monthly.mid), money(b.monthly.high), '']),
    ],
    columnStyles: rtl ? { 0: { cellWidth: 110 } } : { 4: { cellWidth: 110 } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.row.index === shown.length) d.cell.styles.fontStyle = 'bold';
    },
    didDrawCell: (d) => {
      const barCol = rtl ? 0 : 4;
      if (d.section !== 'body' || d.column.index !== barCol || d.row.index >= shown.length) return;
      const w = ((d.cell.width - 8) * shown[d.row.index].range.mid) / max;
      doc.setFillColor(...HAZEL);
      const bx = rtl ? d.cell.x + d.cell.width - 4 - w : d.cell.x + 4;
      doc.rect(bx, d.cell.y + d.cell.height / 2 - 3, w, 6, 'F');
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  if (b.missing.length) {
    doc.setTextColor(122, 77, 0);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(fmt(t.missingNote, { list: b.missing.map((k) => t.cat[k]).join(lang === 'ar' ? '، ' : ', ') }), W - 2 * M);
    text(lines, x0, y + 8);
    y += 8 + lines.length * 12;
  }

  // Upfront + compare
  autoTable(doc, {
    ...tableStyles,
    startY: y + 8,
    head: [cols([t.upfront, t.amount])],
    body: [
      cols([t.upDeposit, money(b.upfront.deposit)]),
      cols([t.upAgent, money(b.upfront.agentFee)]),
      cols([t.upFurniture, money(b.upfront.furniture)]),
      cols([t.upTotal, money(b.upfront.total)]),
    ],
  });
  const bm = DATA.benchmarks.items;
  autoTable(doc, {
    ...tableStyles,
    head: [cols([t.compare, t.amount, t.date])],
    body: [
      cols([t.hungerLine, money(bm.turkis_hunger_line.value ?? 0), bm.turkis_hunger_line.date]),
      cols([t.povertyLine, money(bm.turkis_poverty_line.value ?? 0), bm.turkis_poverty_line.date]),
      cols([t.numbeoFamily, money(bm.numbeo_turkey_family4_excl_rent.value ?? 0), bm.numbeo_turkey_family4_excl_rent.date]),
      cols([t.minWage, money(bm.min_wage_net.value ?? 0), bm.min_wage_net.date]),
      cols([t.yourFood, money(b.categories.find((c) => c.key === 'food')!.range.mid), '']),
    ],
  });

  // Household
  autoTable(doc, {
    ...tableStyles,
    head: [cols([t.stepHousehold, t.age, t.sex, `${t.school} / ${t.childcare}`])],
    body: state.members.map((m, i) =>
      cols([
        m.name || `${t.name} ${i + 1}`,
        String(m.age),
        m.sex === 'm' ? t.male : t.female,
        m.age >= 6 && m.age <= 18 ? ({ none: t.schoolNone, state: t.schoolState, private: t.schoolPrivate }[m.school ?? 'state']) : m.age <= 5 ? ({ none: t.childcareNone, kres: t.childcareKres }[m.childcare ?? 'none']) : '',
      ]),
    ),
  });

  // Housing
  const r = b.rent;
  autoTable(doc, {
    ...tableStyles,
    head: [cols([t.stepHousing, t.value])],
    body: [
      cols([t.district, r.district === 'all' ? t.districtAll : r.district]),
      cols([t.rooms, `${r.rooms} · ${fmt(t.m2, { m2: r.m2 })}`]),
      cols([t.cat.housing, `${money(r.monthly.low)} – ${money(r.monthly.high)} (${t.typical} ${money(r.monthly.mid)})`]),
      cols([t.aidat, money(r.aidat)]),
      cols([t.nextYear, `${money(r.nextYear)} (${r.increasePct}%)`]),
      cols([t.source, fmt(t.basis[r.basis], { n: r.n })]),
    ],
  });

  // Food basket
  const names = Object.fromEntries(DATA.basket.map((i) => [i.id, i.names[lang]]));
  autoTable(doc, {
    ...tableStyles,
    head: [cols([t.sheetFood, t.quantity, t.unitPrice, t.cost])],
    body: b.basket.filter((l) => l.qty > 0).map((l) =>
      cols([
        names[l.id] + (l.chainUsed ? ` (${chainName(l.chainUsed)})` : ''),
        `${l.qty.toFixed(l.unit === 'pcs' ? 0 : 1)} ${t.units[l.unit as 'kg']}`,
        l.source === 'missing' ? '—' : money(l.unitPrice.mid),
        money(l.cost.mid),
      ]),
    ),
  });

  // Furniture
  if (state.furniture.enabled) {
    const fnames = Object.fromEntries(DATA.furnitureItems.map((i) => [i.id, i.names[lang]]));
    const f = state.furniture;
    const tierName = ({ budget: t.tierBudget, mid: t.tierMid, premium: t.tierPremium, used: `${t.tierUsed} ${f.usedPct}%` })[f.tier];
    autoTable(doc, {
      ...tableStyles,
      head: [cols([`${t.sheetFurniture} (${tierName})`, t.qty, t.unitPrice, t.cost])],
      body: b.furniture.lines
        .filter((l) => l.included && l.qty > 0)
        .map((l) => cols([fnames[l.id], String(l.qty), money(chosenCost({ cost: l.unitPrice, source: l.source }, f.tier, f.usedPct)), money(chosenCost(l, f.tier, f.usedPct))])),
    });
  }

  // Notes, sources, assumptions
  const src = [
    `${DATA.food.city.source.name}, ${city} — ${fmtDate(DATA.food.city.fetched_at, lang)}`,
    `${DATA.rent.source.name}, ${city} — ${fmtDate(DATA.rent.fetched_at, lang)}`,
    `${Object.values(DATA.furniture.sellers ?? {}).map((s) => s.name).join(', ')} — ${fmtDate(DATA.furniture.fetched_at, lang)}`,
    ...DATA.fx.sources.map((s) => `${s.name} — ${s.date ?? ''}`),
    ...Object.values(DATA.utilities.items).filter((v) => v.value != null && v.source).map((v) => `${v.source} (${v.date ?? ''})`),
    ...Object.values(DATA.benchmarks.items).map((v) => `${v.source} (${v.date})`),
  ];
  autoTable(doc, {
    ...tableStyles,
    styles: { ...tableStyles.styles, fontSize: 8 },
    head: [cols([t.stepSources])],
    body: [...new Set(src)].map((s) => cols([s])),
  });
  autoTable(doc, {
    ...tableStyles,
    styles: { ...tableStyles.styles, fontSize: 8 },
    head: [cols([t.assumptions])],
    body: [...t.assumptionList, t.disclaimer, ...(state.notes ? [`${t.notes}: ${state.notes}`] : [])].map((s) => cols([s])),
  });

  // Page footer
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...INK2);
    text(`${t.appTitle} · ${i}/${pages}`, x0, doc.internal.pageSize.getHeight() - 20);
  }
  return doc.output('blob');
}
