import { describe, expect, it } from 'vitest';
import { todayInput } from '../../lib/dates.js';
import { buildExpense, emptyValues, fieldForPath, splitSummary, valuesFromExpense } from './expenseForm.js';

const MEMBERS = [
  { id: 'a', name: 'Asha' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Chen' },
];

const filled = (overrides = {}) => ({
  ...emptyValues(MEMBERS, 'a'),
  description: ' Dinner ',
  amount: '1000',
  category: 'food',
  ...overrides,
});

describe('buildExpense', () => {
  it('builds an equal split among the people ticked', () => {
    const values = filled({ included: { a: true, b: false, c: true } });
    const { errors, body } = buildExpense(values, MEMBERS);

    expect(errors).toEqual({});
    expect(body).toEqual({
      description: 'Dinner',
      amountPaise: 100_000,
      paidBy: 'a',
      category: 'food',
      date: todayInput(),
      splitType: 'equal',
      participants: [{ user: 'a' }, { user: 'c' }],
    });
  });

  it('builds an exact split from the amounts typed, skipping blanks', () => {
    const values = filled({ splitType: 'exact', amount: '100.50', shares: { a: '60.25', b: '', c: '40.25' } });
    expect(buildExpense(values, MEMBERS).body.participants).toEqual([
      { user: 'a', sharePaise: 6025 },
      { user: 'c', sharePaise: 4025 },
    ]);
  });

  it('says how much is left to assign in an exact split', () => {
    const values = filled({ splitType: 'exact', shares: { a: '600', b: '', c: '' } });
    expect(buildExpense(values, MEMBERS).errors.participants).toBe(
      '₹400.00 still to assign: the amounts must add up to ₹1,000.00',
    );
  });

  it('says by how much an exact split is over', () => {
    const values = filled({ splitType: 'exact', shares: { a: '600', b: '500', c: '' } });
    expect(buildExpense(values, MEMBERS).errors.participants).toMatch(/₹100\.00 more than the total/);
  });

  it('builds a percentage split and checks it adds up to exactly 100', () => {
    const ok = filled({ splitType: 'percentage', percents: { a: '33.33', b: '33.33', c: '33.34' } });
    expect(buildExpense(ok, MEMBERS).body.participants).toEqual([
      { user: 'a', percent: 33.33 },
      { user: 'b', percent: 33.33 },
      { user: 'c', percent: 33.34 },
    ]);

    const short = filled({ splitType: 'percentage', percents: { a: '50', b: '40', c: '' } });
    expect(buildExpense(short, MEMBERS).errors.participants).toBe('The percents add up to 90%, not 100%');

    const tooPrecise = filled({ splitType: 'percentage', percents: { a: '33.335', b: '', c: '' } });
    expect(buildExpense(tooPrecise, MEMBERS).errors.participants).toMatch(/at most 2 decimals/);
  });

  it('checks every field and returns no body while anything is wrong', () => {
    const values = filled({
      description: '  ',
      amount: '12.345',
      paidBy: 'someone-else',
      date: '2999-01-01',
      included: { a: false, b: false, c: false },
    });
    const { errors, body } = buildExpense(values, MEMBERS);

    expect(body).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['amount', 'date', 'description', 'paidBy', 'participants']);
  });

  it.each([
    ['0', 'The amount must be more than ₹0'],
    ['', 'Enter the amount'],
    ['10000001', /at most ₹1,00,00,000\.00/],
  ])('checks the amount %j', (amount, message) => {
    expect(buildExpense(filled({ amount }), MEMBERS).errors.amount).toMatch(message);
  });
});

describe('valuesFromExpense', () => {
  it('fills the form back in from a saved percentage expense', () => {
    const expense = {
      description: 'Villa',
      amountPaise: 2_400_000,
      paidBy: { id: 'a', name: 'Asha' },
      category: 'travel',
      date: '2026-10-01T12:00:00.000Z',
      splitType: 'percentage',
      splits: [
        { user: { id: 'a', name: 'Asha' }, sharePaise: 1_200_000, percent: 50 },
        { user: { id: 'c', name: 'Chen' }, sharePaise: 1_200_000, percent: 50 },
      ],
    };
    const values = valuesFromExpense(expense, MEMBERS);

    expect(values).toMatchObject({ amount: '24000.00', date: '2026-10-01', percents: { a: '50', b: '', c: '50' } });
    expect(buildExpense(values, MEMBERS).body.participants).toEqual([
      { user: 'a', percent: 50 },
      { user: 'c', percent: 50 },
    ]);
  });
});

describe('splitSummary', () => {
  it('previews an equal split, noting uneven paise', () => {
    expect(splitSummary(filled({ amount: '9' }), MEMBERS)).toBe('₹3.00 each for 3');
    expect(splitSummary(filled({ amount: '10' }), MEMBERS)).toMatch(/^₹3\.33–₹3\.34 each for 3/);
  });
});

describe('fieldForPath', () => {
  it('maps server paths to form fields', () => {
    expect(fieldForPath('amountPaise')).toBe('amount');
    expect(fieldForPath('participants.2.percent')).toBe('participants');
    expect(fieldForPath('paidBy')).toBe('paidBy');
    expect(fieldForPath('body')).toBeUndefined();
  });
});
