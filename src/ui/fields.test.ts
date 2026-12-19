import { describe, expect, it } from 'vitest';
import { parseNum } from './fields';

describe('parseNum', () => {
  it('reads thousands and decimals the way people type them', () => {
    expect(parseNum('12500')).toBe(12500);
    expect(parseNum('12.500')).toBe(12500);
    expect(parseNum('12,500')).toBe(12500);
    expect(parseNum('1.250.000')).toBe(1250000);
    expect(parseNum('12,5')).toBe(12.5);
    expect(parseNum('12.5')).toBe(12.5);
    expect(parseNum('0,750')).toBe(0.75);
    expect(parseNum('1.234,56')).toBe(1234.56);
    expect(parseNum('1,234.56')).toBe(1234.56);
    expect(parseNum('١٢٥٠٠')).toBe(12500);
    expect(parseNum('  ')).toBeNull();
    expect(parseNum('abc')).toBeNaN();
  });
});

describe('parseNum: the Arabic decimal mark', () => {
  it('reads ٫ as a decimal point, never as thousands', () => {
    expect(parseNum('١٫٢٥٠')).toBe(1.25);
    expect(parseNum('١٢٬٥٠٠٫٥')).toBe(12500.5);
  });
});
