import { jsPDF } from 'jspdf';

/**
 * Arabic text for jsPDF.
 *
 * jsPDF ships an Arabic shaper and a bidi engine that run on every text() call, but the bidi
 * engine mangles mixed strings (Arabic with digits, "2+1", Latin place names) and table cells
 * come out reversed. We switch both hooks off once and instead pass jsPDF text that is already
 * shaped (presentation forms) and in visual left-to-right order.
 */
let hooksOff = false;
export function disableJsPdfTextHooks(): void {
  if (hooksOff) return;
  const api = jsPDF.API as unknown as { events: [string, (...a: unknown[]) => unknown][]; processArabic: unknown };
  api.events = api.events.filter(
    ([name, fn]) =>
      !(name === 'preProcessText' && fn === api.processArabic) &&
      !(name === 'postProcessText' && String(fn).includes('doBidiReorder')),
  );
  hooksOff = true;
}

const shapeArabic = (s: string): string => (jsPDF.API as unknown as { processArabic: (t: string) => string }).processArabic(s);

const MARKS = /[‎‏؜‪-‮⁦-⁩]/g;
const RTL_CHAR = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const STRONG_LTR = /[\p{L}\p{N}]/u;
const MIRROR: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };

type Kind = 'R' | 'L' | 'N';
const kind = (c: string): Kind => (RTL_CHAR.test(c) ? 'R' : STRONG_LTR.test(c) ? 'L' : 'N');

/**
 * Reorders one line of a right-to-left paragraph into visual order.
 * Runs of Latin letters and digits (with the neutrals between them, e.g. "TRY 34,045",
 * "Düzce, Merkez", "2026-11") keep their order; everything else is reversed and mirrored.
 */
export function reorderRtl(line: string): string {
  const chars = [...line];
  const kinds = chars.map(kind);
  const segs: { ltr: boolean; text: string }[] = [];
  let i = 0;
  while (i < chars.length) {
    if (kinds[i] === 'L') {
      // extend over neutrals as long as another L follows before any R
      let j = i + 1;
      let lastL = i;
      while (j < chars.length && kinds[j] !== 'R') {
        if (kinds[j] === 'L') lastL = j;
        j++;
      }
      segs.push({ ltr: true, text: chars.slice(i, lastL + 1).join('') });
      i = lastL + 1;
    } else {
      const start = i;
      while (i < chars.length && kinds[i] !== 'L') i++;
      segs.push({ ltr: false, text: chars.slice(start, i).join('') });
    }
  }
  return segs
    .reverse()
    .map((s) => (s.ltr ? s.text : [...s.text].reverse().map((c) => MIRROR[c] ?? c).join('')))
    .join('');
}

const hasRtl = (s: string) => RTL_CHAR.test(s);

/** Shaped, visual-order text for jsPDF. Lines without Arabic only lose bidi marks. */
export function visual(s: string): string {
  const clean = s.replace(MARKS, '');
  return hasRtl(clean) ? reorderRtl(shapeArabic(clean)) : clean;
}
