import { describe, it, expect } from 'vitest';
import { computeBalances, simplifyDebts } from '../src/services/balance.service.js';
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

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const netTotal = (balances) => sum(balances.map((b) => b.netPaise));

// Members a, b, c; three expenses and one settlement.
//
// E1: a pays 900, split equally: a 300, b 300, c 300
//     a +900 -300, b -300, c -300                  -> a +600, b -300, c -300
// E2: b pays 500 for a and c, exact: a 200, c 300
//     b +500, a -200, c -300                        -> a +400, b +200, c -600
// E3: c pays 1000, percentage a 50%, b 25%, c 25% = a 500, b 250, c 250
//     c +1000 -250, a -500, b -250                  -> a -100, b  -50, c +150
// S1: a pays c 50 (from a, to c)
//     a +50, c -50                                  -> a  -50, b  -50, c +100
// Check: -50 + -50 + 100 = 0
const SCENARIO = {
  memberIds: ['a', 'b', 'c'],
  expenses: [
    {
      paidBy: 'a',
      amountPaise: 900,
      splits: [
        { user: 'a', sharePaise: 300 },
        { user: 'b', sharePaise: 300 },
        { user: 'c', sharePaise: 300 },
      ],
    },
    {
      paidBy: 'b',
      amountPaise: 500,
      splits: [
        { user: 'a', sharePaise: 200 },
        { user: 'c', sharePaise: 300 },
      ],
    },
    {
      paidBy: 'c',
      amountPaise: 1000,
      splits: [
        { user: 'a', sharePaise: 500 },
        { user: 'b', sharePaise: 250 },
        { user: 'c', sharePaise: 250 },
      ],
    },
  ],
  settlements: [{ from: 'a', to: 'c', amountPaise: 50 }],
};

describe('computeBalances', () => {
  it('works out 3 members, 3 expenses and 1 settlement', () => {
    const balances = computeBalances(SCENARIO);

    expect(balances).toEqual([
      { user: 'a', netPaise: -50 },
      { user: 'b', netPaise: -50 },
      { user: 'c', netPaise: 100 },
    ]);
    expect(netTotal(balances)).toBe(0);
  });

  it('is positive for whoever the group owes and negative for whoever owes', () => {
    const balances = computeBalances({
      memberIds: ['a', 'b'],
      expenses: [{ paidBy: 'a', amountPaise: 100, splits: [{ user: 'b', sharePaise: 100 }] }],
    });

    expect(balances).toEqual([
      { user: 'a', netPaise: 100 },
      { user: 'b', netPaise: -100 },
    ]);
  });

  it('moves a settlement from "from" (up) to "to" (down)', () => {
    const balances = computeBalances({
      memberIds: ['a', 'b'],
      settlements: [{ from: 'a', to: 'b', amountPaise: 70 }],
    });

    expect(balances).toEqual([
      { user: 'a', netPaise: 70 },
      { user: 'b', netPaise: -70 },
    ]);
  });

  it('lists members first in memberIds order, then non-members (someone who left) after them', () => {
    // z (left the group) paid 300 split equally among a, b, z: 100 each.
    // y (not a member) paid b back 40.
    //   b: -100 (E1 share) - 40 (received from y) = -140
    //   a: -100
    //   c: 0 (member with no activity)
    //   z: +300 - 100 = +200
    //   y: +40
    // Check: -140 - 100 + 0 + 200 + 40 = 0
    const balances = computeBalances({
      memberIds: ['b', 'a', 'c'],
      expenses: [
        {
          paidBy: 'z',
          amountPaise: 300,
          splits: [
            { user: 'a', sharePaise: 100 },
            { user: 'b', sharePaise: 100 },
            { user: 'z', sharePaise: 100 },
          ],
        },
      ],
      settlements: [{ from: 'y', to: 'b', amountPaise: 40 }],
    });

    expect(balances).toEqual([
      { user: 'b', netPaise: -140 },
      { user: 'a', netPaise: -100 },
      { user: 'c', netPaise: 0 },
      { user: 'z', netPaise: 200 },
      { user: 'y', netPaise: 40 },
    ]);
    expect(netTotal(balances)).toBe(0);
  });

  it('orders non-members by first appearance, not alphabetically', () => {
    const balances = computeBalances({
      memberIds: ['a'],
      expenses: [
        {
          paidBy: 'a',
          amountPaise: 200,
          splits: [
            { user: 'q', sharePaise: 100 },
            { user: 'p', sharePaise: 100 },
          ],
        },
      ],
    });

    expect(balances).toEqual([
      { user: 'a', netPaise: 200 },
      { user: 'q', netPaise: -100 },
      { user: 'p', netPaise: -100 },
    ]);
  });

  it('compares ids as strings, so 1 and "1" are one person', () => {
    const balances = computeBalances({
      memberIds: [1, 2],
      expenses: [{ paidBy: '1', amountPaise: 50, splits: [{ user: 2, sharePaise: 50 }] }],
    });

    expect(balances).toEqual([
      { user: '1', netPaise: 50 },
      { user: '2', netPaise: -50 },
    ]);
  });

  it('returns zero for every member when nothing has happened', () => {
    expect(computeBalances({ memberIds: ['a', 'b'] })).toEqual([
      { user: 'a', netPaise: 0 },
      { user: 'b', netPaise: 0 },
    ]);
  });

  it('returns [] for an empty group', () => {
    expect(computeBalances({})).toEqual([]);
  });
});

describe('simplifyDebts', () => {
  it('returns [] when everyone is settled', () => {
    expect(
      simplifyDebts([
        { user: 'a', netPaise: 0 },
        { user: 'b', netPaise: 0 },
      ]),
    ).toEqual([]);
  });

  it('returns [] for empty input', () => {
    expect(simplifyDebts([])).toEqual([]);
  });

  it('has the one debtor pay the one creditor', () => {
    expect(
      simplifyDebts([
        { user: 'a', netPaise: -100 },
        { user: 'b', netPaise: 100 },
      ]),
    ).toEqual([{ from: 'a', to: 'b', amountPaise: 100 }]);
  });

  it('settles the worked computeBalances scenario', () => {
    // a -50, b -50, c +100: a and b tie as debtors, a (smaller id) pays first.
    expect(simplifyDebts(computeBalances(SCENARIO))).toEqual([
      { from: 'a', to: 'c', amountPaise: 50 },
      { from: 'b', to: 'c', amountPaise: 50 },
    ]);
  });

  it('breaks ties by smaller user id, whatever the input order', () => {
    // Debtors c 100, d 100 (tie -> c); creditors a 100, b 100 (tie -> a).
    // c pays a 100; then d pays b 100.
    const expected = [
      { from: 'c', to: 'a', amountPaise: 100 },
      { from: 'd', to: 'b', amountPaise: 100 },
    ];
    expect(
      simplifyDebts([
        { user: 'd', netPaise: -100 },
        { user: 'b', netPaise: 100 },
        { user: 'c', netPaise: -100 },
        { user: 'a', netPaise: 100 },
      ]),
    ).toEqual(expected);
    expect(
      simplifyDebts([
        { user: 'a', netPaise: 100 },
        { user: 'b', netPaise: 100 },
        { user: 'c', netPaise: -100 },
        { user: 'd', netPaise: -100 },
      ]),
    ).toEqual(expected);
  });

  it('compares ids as strings when breaking ties ("10" comes before "9")', () => {
    expect(
      simplifyDebts([
        { user: '9', netPaise: -50 },
        { user: '10', netPaise: -50 },
        { user: 'z', netPaise: 100 },
      ]),
    ).toEqual([
      { from: '10', to: 'z', amountPaise: 50 },
      { from: '9', to: 'z', amountPaise: 50 },
    ]);
  });

  it('repeatedly has the largest debtor pay the largest creditor the smaller amount', () => {
    // Start: a +400, b +100, c -250, d -250
    // 1. debtors tie c/d -> c; largest creditor a: c pays a min(250, 400) = 250 -> a +150
    // 2. d (250) pays the largest creditor a (150 > b's 100): 150 -> d -100, a 0
    // 3. d pays b 100 -> everyone 0
    expect(
      simplifyDebts([
        { user: 'a', netPaise: 400 },
        { user: 'b', netPaise: 100 },
        { user: 'c', netPaise: -250 },
        { user: 'd', netPaise: -250 },
      ]),
    ).toEqual([
      { from: 'c', to: 'a', amountPaise: 250 },
      { from: 'd', to: 'a', amountPaise: 150 },
      { from: 'd', to: 'b', amountPaise: 100 },
    ]);
  });

  it('does not change the balances passed in', () => {
    const balances = [
      { user: 'a', netPaise: -100 },
      { user: 'b', netPaise: 100 },
    ];
    simplifyDebts(balances);
    expect(balances).toEqual([
      { user: 'a', netPaise: -100 },
      { user: 'b', netPaise: 100 },
    ]);
  });

  it.each([
    {
      label: 'balances that do not add up to zero',
      balances: [
        { user: 'a', netPaise: 100 },
        { user: 'b', netPaise: -50 },
      ],
    },
    {
      label: 'a non-integer balance',
      balances: [
        { user: 'a', netPaise: 0.5 },
        { user: 'b', netPaise: -0.5 },
      ],
    },
    {
      label: 'the same user twice',
      balances: [
        { user: 'a', netPaise: 100 },
        { user: 'a', netPaise: -100 },
      ],
    },
  ])('throws a plain Error (not an ApiError) for $label', ({ balances }) => {
    const err = thrownBy(() => simplifyDebts(balances));
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.name).toBe('Error');
    expect(err.code).toBeUndefined();
    expect(err.statusCode).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Property tests: 200 seeded random groups.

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
const pick = (rng, items) => items[randInt(rng, 0, items.length - 1)];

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

function randomExpense(rng, pool) {
  const amountPaise = rng() < 0.3 ? randInt(rng, 1, 20) : randInt(rng, 1, 1_000_000);
  const splitType = pick(rng, ['equal', 'exact', 'percentage']);
  let users = pool.filter(() => rng() < 0.6);
  if (users.length === 0) users = [pick(rng, pool)];

  let participants;
  if (splitType === 'equal') {
    participants = users.map((user) => ({ user }));
  } else if (splitType === 'exact') {
    const shares = randomPartition(rng, amountPaise, users.length);
    participants = users.map((user, i) => ({ user, sharePaise: shares[i] }));
  } else {
    const basisPoints = randomPartition(rng, 10_000, users.length);
    participants = users.map((user, i) => ({ user, percent: basisPoints[i] / 100 }));
  }

  return {
    paidBy: pick(rng, pool),
    amountPaise,
    splits: computeSplits({ amountPaise, splitType, participants }),
  };
}

function randomGroup(rng) {
  const memberIds = Array.from({ length: randInt(rng, 1, 6) }, (_, i) => `m${i}`);
  // Sometimes someone who has left the group still appears in old expenses and settlements.
  const pool = rng() < 0.3 ? [...memberIds, 'x0'] : memberIds;

  const expenses = Array.from({ length: randInt(rng, 0, 8) }, () => randomExpense(rng, pool));
  const settlements =
    pool.length < 2
      ? []
      : Array.from({ length: randInt(rng, 0, 4) }, () => {
          const from = pick(rng, pool);
          let to = pick(rng, pool);
          while (to === from) to = pick(rng, pool);
          return { from, to, amountPaise: randInt(rng, 1, 1_000_000) };
        });

  return { memberIds, expenses, settlements };
}

describe('balances property (200 seeded random groups)', () => {
  it('balances add to zero, and the simplified payments settle everyone within the bound', () => {
    const rng = mulberry32(0xba1a9ce);
    for (let k = 0; k < 200; k += 1) {
      const group = randomGroup(rng);
      const context = `case ${k}: ${JSON.stringify(group)}`;
      const balances = computeBalances(group);

      // Members first, in order; the total is zero.
      expect(
        balances.slice(0, group.memberIds.length).map((b) => b.user),
        context,
      ).toEqual(group.memberIds);
      expect(netTotal(balances), context).toBe(0);

      const payments = simplifyDebts(balances);
      for (const payment of payments) {
        expect(Number.isInteger(payment.amountPaise) && payment.amountPaise > 0, context).toBe(true);
        expect(payment.from, context).not.toBe(payment.to);
      }
      const owedTotal = sum(balances.filter((b) => b.netPaise > 0).map((b) => b.netPaise));
      expect(sum(payments.map((p) => p.amountPaise)), context).toBe(owedTotal);

      // Recording the payments as settlements brings every balance to zero.
      const after = computeBalances({
        ...group,
        settlements: [...group.settlements, ...payments],
      });
      for (const b of after) expect(b.netPaise, `${context} user ${b.user}`).toBe(0);

      // At most (number of non-zero balances - 1) payments, or none when all are zero.
      const nonZero = balances.filter((b) => b.netPaise !== 0).length;
      expect(payments.length, context).toBeLessThanOrEqual(Math.max(nonZero - 1, 0));
    }
  });
});
