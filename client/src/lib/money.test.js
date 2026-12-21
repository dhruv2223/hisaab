import { describe, expect, it } from 'vitest';
import {
  formatPaise,
  formatPaiseCompact,
  paiseToInput,
  parsePercent,
  parseRupees,
  previewEqualShares,
} from './money.js';

describe('parseRupees', () => {
  it.each([
    ['450', 45_000],
    ['450.5', 45_050],
    ['450.05', 45_005],
    ['0.1', 10],
    ['₹ 1,23,456.78', 12_345_678],
    ['  12 ', 1_200],
    ['12.', 1_200],
  ])('reads %j as %d paise', (text, paise) => {
    expect(parseRupees(text)).toBe(paise);
  });

  it.each(['', 'abc', '-5', '1.234', '1e3', '12.3.4', '1234567890'])('rejects %j', (text) => {
    expect(parseRupees(text)).toBeNull();
  });

  it('never goes through floating-point rupees: 0.29 is exactly 29 paise', () => {
    // 0.29 * 100 === 28.999999999999996 in floating point.
    expect(parseRupees('0.29')).toBe(29);
    expect(parseRupees('1.15')).toBe(115);
  });
});

describe('formatting', () => {
  it('formats paise as rupees with Indian digit grouping', () => {
    expect(formatPaise(12_345_678)).toBe('₹1,23,456.78');
    expect(formatPaise(5)).toBe('₹0.05');
  });

  it('round-trips through the input form', () => {
    for (const paise of [0, 5, 100, 285_050, 12_345_678]) {
      expect(parseRupees(paiseToInput(paise))).toBe(paise);
    }
  });

  it('shortens amounts in thousands, lakhs and crores', () => {
    expect([0, 68_430, 99_999, 2_000_000, 1_250_000, 25_000_000, 1_500_000_000].map(formatPaiseCompact)).toEqual([
      '₹0',
      '₹684',
      '₹1k',
      '₹20k',
      '₹12.5k',
      '₹2.5L',
      '₹1.5Cr',
    ]);
  });
});

describe('previewEqualShares', () => {
  it('matches the server: leftover paise go to the first people', () => {
    expect(previewEqualShares(1000, 3)).toEqual([334, 333, 333]);
    expect(previewEqualShares(10, 4)).toEqual([3, 3, 2, 2]);
  });

  it('is empty without a valid amount or people', () => {
    expect(previewEqualShares(0, 3)).toEqual([]);
    expect(previewEqualShares(100, 0)).toEqual([]);
  });
});

describe('parsePercent', () => {
  it('reads percents as basis points', () => {
    expect(parsePercent('33.33')).toBe(3333);
    expect(parsePercent('100')).toBe(10_000);
    expect(parsePercent('0.5')).toBe(50);
  });

  it.each(['100.01', '33.335', '-1', 'ten', ''])('rejects %j', (text) => {
    expect(parsePercent(text)).toBeNull();
  });
});
