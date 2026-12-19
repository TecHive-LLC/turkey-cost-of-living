import { describe, expect, it } from 'vitest';
import { reorderRtl, visual } from './rtl';

describe('rtl', () => {
  it('reverses Arabic and keeps Latin/number runs in order', () => {
    expect(reorderRtl('ابت TRY 34,045')).toBe('TRY 34,045 تبا');
    expect(reorderRtl('غرفة 2+1 في Düzce, Merkez')).toBe('Düzce, Merkez يف 2+1 ةفرغ');
  });
  it('mirrors brackets inside Arabic runs', () => {
    expect(reorderRtl('أ (ب)')).toBe('(ب) أ');
  });
  it('leaves pure LTR text alone and strips bidi marks', () => {
    expect(visual('‏34,045 TRY')).toBe('34,045 TRY');
    expect(visual('Düzce cost of living')).toBe('Düzce cost of living');
  });
  it('shapes Arabic into presentation forms', () => {
    const v = visual('سلام');
    expect([...v].every((c) => c.charCodeAt(0) >= 0xfb50)).toBe(true);
  });
});
