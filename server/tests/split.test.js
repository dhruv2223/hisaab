import { describe, it, expect } from 'vitest';
import { computeSplits } from '../src/services/split.service.js';
import ApiError from '../src/utils/ApiError.js';

// Calls fn and returns what it threw; fails the test if it returned normally.
function thrownBy(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('Expected the call to throw, but it returned normally');
}

// Asserts fn throws a 400 ApiError with the given code, and returns the error.
function expectApiError(fn, code) {
  const err = thrownBy(fn);
  expect(err).toBeInstanceOf(ApiError);
  expect(err.statusCode).toBe(400);
  expect(err.code).toBe(code);
  return err;
}

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const sharesOf = (splits) => splits.map((s) => s.sharePaise);
const usersOf = (splits) => splits.map((s) => s.user);

const equal = (amountPaise, ...users) =>
  computeSplits({
    amountPaise,
    splitType: 'equal',
    participants: users.map((user) => ({ user })),
  });

// entries: [[user, sharePaise], ...]
const exact = (amountPaise, entries) =>
  computeSplits({
    amountPaise,
    splitType: 'exact',
    participants: entries.map(([user, sharePaise]) => ({ user, sharePaise })),
  });

// percents are given to users 'a', 'b', 'c', ... in order.
const percentage = (amountPaise, percents) =>
  computeSplits({
    amountPaise,
    splitType: 'percentage',
    participants: percents.map((percent, i) => ({ user: String.fromCharCode(97 + i), percent })),
  });

describe('computeSplits: equal', () => {
  it('gives the leftover paisa to the first participant: 1000 among 3 is 334, 333, 333', () => {
    expect(equal(1000, 'a', 'b', 'c')).toEqual([
      { user: 'a', sharePaise: 334 },
      { user: 'b', sharePaise: 333 },
      { user: 'c', sharePaise: 333 },
    ]);
  });

  it('gives 1 paisa among 3 to the first participant: 1, 0, 0', () => {
    expect(sharesOf(equal(1, 'a', 'b', 'c'))).toEqual([1, 0, 0]);
  });

  it('spreads several leftover paise one each, in order: 10 among 4 is 3, 3, 2, 2', () => {
    // floor(10 / 4) = 2, leftover 10 % 4 = 2 -> the first two get one more.
    expect(sharesOf(equal(10, 'a', 'b', 'c', 'd'))).toEqual([3, 3, 2, 2]);
  });

  it('splits an amount that divides evenly into equal shares', () => {
    expect(sharesOf(equal(900, 'a', 'b', 'c'))).toEqual([300, 300, 300]);
  });

  it('gives a single participant the whole amount', () => {
    expect(equal(777, 'a')).toEqual([{ user: 'a', sharePaise: 777 }]);
  });

  it('returns user ids as strings, in the order given', () => {
    // floor(5 / 2) = 2, leftover 1 goes to the first participant (2).
    const splits = equal(5, 2, 1);
    expect(usersOf(splits)).toEqual(['2', '1']);
    expect(sharesOf(splits)).toEqual([3, 2]);
  });
});

describe('computeSplits: exact', () => {
  it('returns the shares as given, including a zero share', () => {
    expect(
      exact(1000, [
        ['a', 600],
        ['b', 400],
        ['c', 0],
      ]),
    ).toEqual([
      { user: 'a', sharePaise: 600 },
      { user: 'b', sharePaise: 400 },
      { user: 'c', sharePaise: 0 },
    ]);
  });

  it('rejects shares that add up to less than the amount, naming both totals', () => {
    const err = expectApiError(
      () =>
        exact(1000, [
          ['a', 400],
          ['b', 500],
        ]),
      'SPLIT_SUM_MISMATCH',
    );
    expect(err.message).toContain('900');
    expect(err.message).toContain('1000');
  });

  it('rejects shares that add up to more than the amount, naming both totals', () => {
    const err = expectApiError(
      () =>
        exact(1000, [
          ['a', 600],
          ['b', 500],
        ]),
      'SPLIT_SUM_MISMATCH',
    );
    expect(err.message).toContain('1100');
    expect(err.message).toContain('1000');
  });

  it.each([
    { label: 'a negative share', share: -100 },
    { label: 'a fractional share', share: 10.5 },
    { label: 'a missing share', share: undefined },
    { label: 'a share given as a string', share: '500' },
  ])('rejects $label with INVALID_SHARE', ({ share }) => {
    expectApiError(
      () =>
        exact(1000, [
          ['a', share],
          ['b', 1000],
        ]),
      'INVALID_SHARE',
    );
  });
});

describe('computeSplits: percentage', () => {
  it('splits 100 paise at 33.33 / 33.33 / 33.34 into 33, 33, 34', () => {
    // bp 3333, 3333, 3334 -> raw 333300, 333300, 333400
    // floors 33, 33, 33 (= 99), remainders 3300, 3300, 3400
    // leftover 1 -> largest remainder (3400, the third).
    expect(percentage(100, [33.33, 33.33, 33.34])).toEqual([
      { user: 'a', sharePaise: 33 },
      { user: 'b', sharePaise: 33 },
      { user: 'c', sharePaise: 34 },
    ]);
  });

  it('gives the leftover paisa to the largest remainder: 1000 at 33.33 / 33.33 / 33.34', () => {
    // raw shares 333.3, 333.3, 333.4 -> floors 333, 333, 333 (= 999)
    // remainders (amount * bp % 10000): 3000, 3000, 4000
    // leftover 1 -> the third (4000) -> 333, 333, 334.
    expect(sharesOf(percentage(1000, [33.33, 33.33, 33.34]))).toEqual([333, 333, 334]);
  });

  it('ranks by remainder, not by percent size: 999 at 33.33 / 33.33 / 33.34', () => {
    // raw 999 * 3333 = 3329667, 3329667; 999 * 3334 = 3330666
    // floors 332, 332, 333 (= 997), remainders 9667, 9667, 666
    // leftover 2 -> the two 9667s (first and second) -> 333, 333, 333.
    expect(sharesOf(percentage(999, [33.33, 33.33, 33.34]))).toEqual([333, 333, 333]);
  });

  it('hands out several leftover paise by remainder, then by order: 2 at 33.33 / 33.33 / 33.34', () => {
    // raw 6666, 6666, 6668 -> floors 0, 0, 0, remainders 6666, 6666, 6668
    // leftover 2 -> the third (6668), then the tie between first and second goes to the first.
    expect(sharesOf(percentage(2, [33.33, 33.33, 33.34]))).toEqual([1, 0, 1]);
  });

  it('breaks equal remainders by the order given: 10 at 50 / 25 / 25 is 5, 3, 2', () => {
    // raw 50000, 25000, 25000 -> floors 5, 2, 2 (= 9), remainders 0, 5000, 5000
    // leftover 1 -> tie between second and third goes to the second.
    expect(sharesOf(percentage(10, [50, 25, 25]))).toEqual([5, 3, 2]);
  });

  it('breaks equal remainders by the order given: 1 paisa at 50 / 50 is 1, 0', () => {
    // raw 5000, 5000 -> floors 0, 0, remainders 5000, 5000 -> leftover 1 to the first.
    expect(sharesOf(percentage(1, [50, 50]))).toEqual([1, 0]);
  });

  it('gives a 0 percent participant nothing, even when listed first and paise are left over', () => {
    // raw 0, 5000, 5000 -> remainders 0, 5000, 5000 -> leftover 1 to the second.
    expect(sharesOf(percentage(1, [0, 50, 50]))).toEqual([0, 1, 0]);
    expect(sharesOf(percentage(1000, [0, 100]))).toEqual([0, 1000]);
  });

  it('accepts percents with two decimal places that divide exactly', () => {
    // bp 1250, 8750 -> 125, 875 with no leftover.
    expect(sharesOf(percentage(1000, [12.5, 87.5]))).toEqual([125, 875]);
  });

  it('gives a single 100 percent participant the whole amount', () => {
    expect(percentage(12345, [100])).toEqual([{ user: 'a', sharePaise: 12345 }]);
  });

  it.each([
    { label: 'a negative percent (-1)', percent: -1 },
    { label: 'a percent above 100 (100.01)', percent: 100.01 },
    { label: 'a percent with three decimals (33.333)', percent: 33.333 },
    { label: 'a percent given as a string', percent: '50' },
    { label: 'NaN', percent: NaN },
    { label: 'Infinity', percent: Infinity },
    { label: 'a missing percent', percent: undefined },
  ])('rejects $label with INVALID_PERCENT', ({ percent }) => {
    expectApiError(() => percentage(1000, [percent, 50]), 'INVALID_PERCENT');
  });

  it('rejects percents adding up to less than 100 with PERCENT_SUM_MISMATCH', () => {
    const err = expectApiError(() => percentage(1000, [50, 49.99]), 'PERCENT_SUM_MISMATCH');
    expect(err.message).toContain('99.99');
  });

  it('rejects percents adding up to more than 100 with PERCENT_SUM_MISMATCH', () => {
    const err = expectApiError(() => percentage(1000, [60, 50]), 'PERCENT_SUM_MISMATCH');
    expect(err.message).toContain('110');
  });
});

describe('computeSplits: validation errors', () => {
  it.each([
    { label: 'zero', amountPaise: 0 },
    { label: 'a negative amount', amountPaise: -100 },
    { label: 'a fractional amount (10.5)', amountPaise: 10.5 },
    { label: "a string ('100')", amountPaise: '100' },
    { label: 'NaN', amountPaise: NaN },
  ])('rejects $label with INVALID_AMOUNT', ({ amountPaise }) => {
    expectApiError(
      () => computeSplits({ amountPaise, splitType: 'equal', participants: [{ user: 'a' }] }),
      'INVALID_AMOUNT',
    );
  });

  it('rejects an empty participant list with NO_PARTICIPANTS', () => {
    expectApiError(
      () => computeSplits({ amountPaise: 100, splitType: 'equal', participants: [] }),
      'NO_PARTICIPANTS',
    );
  });

  it('rejects missing participants with NO_PARTICIPANTS', () => {
    expectApiError(
      () => computeSplits({ amountPaise: 100, splitType: 'equal' }),
      'NO_PARTICIPANTS',
    );
    expectApiError(
      () => computeSplits({ amountPaise: 100, splitType: 'equal', participants: null }),
      'NO_PARTICIPANTS',
    );
  });

  it('rejects the same user twice with DUPLICATE_PARTICIPANT', () => {
    expectApiError(() => equal(100, 'a', 'b', 'a'), 'DUPLICATE_PARTICIPANT');
  });

  it('treats ids as strings when finding duplicates (1 and "1" are the same user)', () => {
    expectApiError(() => equal(100, 1, '1'), 'DUPLICATE_PARTICIPANT');
  });

  it.each([
    { label: 'a participant with no user', participant: {} },
    { label: 'an empty user id', participant: { user: '' } },
    { label: 'a whitespace-only user id', participant: { user: '   ' } },
    { label: 'a null user id', participant: { user: null } },
    { label: 'a null participant', participant: null },
  ])('rejects $label with INVALID_PARTICIPANT', ({ participant }) => {
    expectApiError(
      () =>
        computeSplits({
          amountPaise: 100,
          splitType: 'equal',
          participants: [{ user: 'a' }, participant],
        }),
      'INVALID_PARTICIPANT',
    );
  });

  it.each([
    { label: "'thirds'", splitType: 'thirds' },
    { label: 'a missing split type', splitType: undefined },
  ])('rejects $label with INVALID_SPLIT_TYPE', ({ splitType }) => {
    expectApiError(
      () => computeSplits({ amountPaise: 100, splitType, participants: [{ user: 'a' }] }),
      'INVALID_SPLIT_TYPE',
    );
  });
});

// ---------------------------------------------------------------------------
// Property tests: 200 seeded random cases per split type.

// mulberry32: a tiny seeded PRNG so the "random" cases are the same on every run.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

// n non-negative integers that add up to total.
function randomPartition(rng, total, n) {
  const cuts = Array.from({ length: n - 1 }, () => randInt(rng, 0, total)).sort((x, y) => x - y);
  const parts = [];
  let previous = 0;
  for (const cut of cuts) {
    parts.push(cut - previous);
    previous = cut;
  }
  parts.push(total - previous);
  return parts;
}

function randomCase(rng) {
  // Many tiny amounts (where leftover paise matter most) plus large ones up to the 1e9 cap.
  const amountPaise = rng() < 0.4 ? randInt(rng, 1, 20) : randInt(rng, 1, 1_000_000_000);
  const users = Array.from({ length: randInt(rng, 1, 8) }, (_, i) => `u${i}`);
  return { amountPaise, users };
}

describe('computeSplits property: shares always add up to the amount (200 seeded cases each)', () => {
  const CASES = 200;

  it('equal', () => {
    const rng = mulberry32(0x5eed01);
    for (let k = 0; k < CASES; k += 1) {
      const { amountPaise, users } = randomCase(rng);
      const context = `case ${k}: ${amountPaise} paise among ${users.length}`;
      const splits = computeSplits({
        amountPaise,
        splitType: 'equal',
        participants: users.map((user) => ({ user })),
      });
      const shares = sharesOf(splits);

      expect(usersOf(splits), context).toEqual(users);
      expect(sum(shares), context).toBe(amountPaise);
      expect(shares.every((s) => Number.isInteger(s) && s >= 0), context).toBe(true);
      // Nobody gets more than one paisa more than anyone else, and the extra paise go first.
      expect(Math.max(...shares) - Math.min(...shares), context).toBeLessThanOrEqual(1);
      for (let i = 1; i < shares.length; i += 1) {
        expect(shares[i], context).toBeLessThanOrEqual(shares[i - 1]);
      }
    }
  });

  it('exact', () => {
    const rng = mulberry32(0x5eed02);
    for (let k = 0; k < CASES; k += 1) {
      const { amountPaise, users } = randomCase(rng);
      const given = randomPartition(rng, amountPaise, users.length);
      const context = `case ${k}: ${amountPaise} paise as ${given.join('/')}`;
      const splits = computeSplits({
        amountPaise,
        splitType: 'exact',
        participants: users.map((user, i) => ({ user, sharePaise: given[i] })),
      });

      expect(usersOf(splits), context).toEqual(users);
      expect(sharesOf(splits), context).toEqual(given);
      expect(sum(sharesOf(splits)), context).toBe(amountPaise);
    }
  });

  it('percentage', () => {
    const rng = mulberry32(0x5eed03);
    for (let k = 0; k < CASES; k += 1) {
      const { amountPaise, users } = randomCase(rng);
      // Valid percentages: basis points adding up to 10000, passed as bp / 100.
      const basisPoints = randomPartition(rng, 10_000, users.length);
      const context = `case ${k}: ${amountPaise} paise at bp ${basisPoints.join('/')}`;
      const splits = computeSplits({
        amountPaise,
        splitType: 'percentage',
        participants: users.map((user, i) => ({ user, percent: basisPoints[i] / 100 })),
      });
      const shares = sharesOf(splits);

      expect(usersOf(splits), context).toEqual(users);
      expect(sum(shares), context).toBe(amountPaise);
      shares.forEach((share, i) => {
        // Each share is its floor, or one more than its floor; 0% always gets 0.
        const floor = Math.floor((amountPaise * basisPoints[i]) / 10_000);
        expect(share - floor, context).toBeGreaterThanOrEqual(0);
        expect(share - floor, context).toBeLessThanOrEqual(1);
        if (basisPoints[i] === 0) expect(share, context).toBe(0);
      });
    }
  });
});
