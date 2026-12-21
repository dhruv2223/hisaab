import { describe, it, expect, beforeEach } from 'vitest';
import Expense from '../src/models/Expense.js';
import { useTestDB } from './helpers/db.js';
import { createGroup, equalExpense, signUp, today } from './helpers/api.js';

useTestDB();

let asha, ben, chen, outsider, group, url;

beforeEach(async () => {
  asha = await signUp('Asha');
  ben = await signUp('Ben');
  chen = await signUp('Chen');
  outsider = await signUp('Outsider');
  group = await createGroup(asha, [ben, chen]);
  url = `/api/groups/${group.id}/expenses`;
});

const shares = (expense) => expense.splits.map((s) => [s.user.name, s.sharePaise]);

describe('POST /api/groups/:groupId/expenses', () => {
  it('creates an equal split, giving leftover paise to the first people', async () => {
    const res = await asha.agent.post(url).send(equalExpense(asha, [asha, ben, chen], 1000));

    expect(res.status).toBe(201);
    const { expense } = res.body.data;
    expect(expense).toMatchObject({
      description: 'Groceries',
      amountPaise: 1000,
      category: 'groceries',
      splitType: 'equal',
      paidBy: { id: asha.user.id, name: 'Asha' },
      createdBy: asha.user.id,
    });
    expect(shares(expense)).toEqual([
      ['Asha', 334],
      ['Ben', 333],
      ['Chen', 333],
    ]);
    expect(expense.date.slice(0, 10)).toBe(today());
  });

  it('creates an exact split', async () => {
    const res = await asha.agent.post(url).send({
      ...equalExpense(ben, [], 2500),
      splitType: 'exact',
      participants: [
        { user: asha.user.id, sharePaise: 1000 },
        { user: chen.user.id, sharePaise: 1500 },
      ],
    });
    expect(res.status).toBe(201);
    expect(shares(res.body.data.expense)).toEqual([
      ['Asha', 1000],
      ['Chen', 1500],
    ]);
  });

  it('creates a percentage split and keeps each percent for editing', async () => {
    const res = await asha.agent.post(url).send({
      ...equalExpense(asha, [], 100),
      splitType: 'percentage',
      participants: [
        { user: asha.user.id, percent: 33.33 },
        { user: ben.user.id, percent: 33.33 },
        { user: chen.user.id, percent: 33.34 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.expense.splits.map((s) => [s.sharePaise, s.percent])).toEqual([
      [33, 33.33],
      [33, 33.33],
      [34, 33.34],
    ]);
  });

  it.each([
    ['shares that do not add up', { splitType: 'exact', participants: 'mismatch' }, 'SPLIT_SUM_MISMATCH'],
    ['percents that do not add up to 100', { splitType: 'percentage', participants: 'percent90' }, 'PERCENT_SUM_MISMATCH'],
    ['the same person twice', { participants: 'twice' }, 'DUPLICATE_PARTICIPANT'],
  ])('rejects %s', async (_label, overrides, code) => {
    const participants = {
      mismatch: [
        { user: asha.user.id, sharePaise: 400 },
        { user: ben.user.id, sharePaise: 500 },
      ],
      percent90: [
        { user: asha.user.id, percent: 50 },
        { user: ben.user.id, percent: 40 },
      ],
      twice: [{ user: asha.user.id }, { user: asha.user.id }],
    }[overrides.participants];

    const res = await asha.agent.post(url).send({ ...equalExpense(asha, [], 1000), ...overrides, participants });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
    expect(await Expense.countDocuments()).toBe(0);
  });

  it('rejects a payer from outside the group', async () => {
    const res = await asha.agent.post(url).send(equalExpense(outsider, [asha], 1000));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PAYER_NOT_MEMBER');
    expect(res.body.error.details).toEqual([{ path: 'paidBy', message: 'must be a member of this group' }]);
  });

  it('rejects a participant from outside the group, pointing at them', async () => {
    const res = await asha.agent.post(url).send(equalExpense(asha, [asha, outsider], 1000));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PARTICIPANT_NOT_MEMBER');
    expect(res.body.error.details[0].path).toBe('participants.1.user');
  });

  it.each([
    ['amount in rupees with decimals', { amountPaise: 10.5 }, 'amountPaise'],
    ['zero amount', { amountPaise: 0 }, 'amountPaise'],
    ['amount as a string', { amountPaise: '1000' }, 'amountPaise'],
    ['empty description', { description: '   ' }, 'description'],
    ['unknown category', { category: 'gadgets' }, 'category'],
    ['unknown split type', { splitType: 'thirds' }, 'splitType'],
    ['date in the future', { date: '2999-01-01' }, 'date'],
    ['badly formatted date', { date: '21/12/2026' }, 'date'],
    ['no participants', { participants: [] }, 'participants'],
    ['an exact split without shares', { splitType: 'exact' }, 'participants.0.sharePaise'],
    ['a malformed user id', { paidBy: 'abc' }, 'paidBy'],
    ['an unknown field', { tip: 50 }, 'body'],
  ])('rejects %s with a field-level error', async (_label, overrides, path) => {
    const res = await asha.agent.post(url).send({ ...equalExpense(asha, [asha, ben], 1000), ...overrides });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path)).toContain(path);
  });

  it('is only open to members', async () => {
    const res = await outsider.agent.post(url).send(equalExpense(asha, [asha], 1000));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('GROUP_NOT_FOUND');
  });
});

describe('GET /api/groups/:groupId/expenses', () => {
  beforeEach(async () => {
    const days = ['2026-01-05', '2026-03-10', '2026-02-20'];
    for (const [i, date] of days.entries()) {
      await asha.agent
        .post(url)
        .send(equalExpense(asha, [asha, ben], 100 * (i + 1), { date, description: `E${i}`, category: i === 2 ? 'food' : 'groceries' }));
    }
  });

  it('lists newest first with pagination', async () => {
    const page1 = await ben.agent.get(`${url}?limit=2`);
    expect(page1.status).toBe(200);
    expect(page1.body.data.expenses.map((e) => e.description)).toEqual(['E1', 'E2']);
    expect(page1.body.data.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const page2 = await ben.agent.get(`${url}?limit=2&page=2`);
    expect(page2.body.data.expenses.map((e) => e.description)).toEqual(['E0']);
  });

  it('filters by category', async () => {
    const res = await ben.agent.get(`${url}?category=food`);
    expect(res.body.data.expenses.map((e) => e.description)).toEqual(['E2']);
  });

  it('rejects a bad query', async () => {
    const res = await ben.agent.get(`${url}?limit=1000`);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('limit');
  });

  it("doesn't show another group's expenses", async () => {
    const other = await createGroup(asha, [], 'Other');
    const res = await asha.agent.get(`/api/groups/${other.id}/expenses`);
    expect(res.body.data.expenses).toEqual([]);
  });
});

describe('one expense', () => {
  let expense;

  beforeEach(async () => {
    const res = await asha.agent.post(url).send(equalExpense(asha, [asha, ben, chen], 900));
    expense = res.body.data.expense;
  });

  it('gets it', async () => {
    const res = await chen.agent.get(`${url}/${expense.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.expense.id).toBe(expense.id);
  });

  it('replaces it, recomputing the split, and the balances follow', async () => {
    const res = await ben.agent.put(`${url}/${expense.id}`).send({
      ...equalExpense(ben, [], 1200, { description: 'Groceries (fixed)' }),
      splitType: 'exact',
      participants: [
        { user: asha.user.id, sharePaise: 600 },
        { user: chen.user.id, sharePaise: 600 },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.expense).toMatchObject({
      description: 'Groceries (fixed)',
      amountPaise: 1200,
      paidBy: { id: ben.user.id },
      splitType: 'exact',
    });

    const balances = await asha.agent.get(`/api/groups/${group.id}/balances`);
    expect(balances.body.data.balances.map((b) => b.netPaise)).toEqual([-600, 1200, -600]);
  });

  it('validates the replacement like a new expense', async () => {
    const res = await asha.agent.put(`${url}/${expense.id}`).send(equalExpense(asha, [asha], 0));
    expect(res.status).toBe(400);
    const stored = await Expense.findById(expense.id);
    expect(stored.amountPaise).toBe(900);
  });

  it('deletes it', async () => {
    const res = await ben.agent.delete(`${url}/${expense.id}`);
    expect(res.status).toBe(204);
    expect(await Expense.countDocuments()).toBe(0);
    expect((await ben.agent.get(`${url}/${expense.id}`)).status).toBe(404);
  });

  it("can't be reached through another group's URL", async () => {
    const other = await createGroup(asha, [], 'Other');
    const res = await asha.agent.get(`/api/groups/${other.id}/expenses/${expense.id}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('EXPENSE_NOT_FOUND');
  });

  it('rejects a malformed expense id', async () => {
    const res = await asha.agent.get(`${url}/nope`);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('expenseId');
  });
});
