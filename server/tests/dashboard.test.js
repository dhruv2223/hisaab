import { describe, it, expect, beforeEach } from 'vitest';
import { lastMonths } from '../src/services/dashboard.service.js';
import { useTestDB } from './helpers/db.js';
import { app, createGroup, equalExpense, request, signUp, today } from './helpers/api.js';

useTestDB();

let asha, ben, chen;

beforeEach(async () => {
  asha = await signUp('Asha');
  ben = await signUp('Ben');
  chen = await signUp('Chen');
});

describe('lastMonths', () => {
  it('counts back across a year boundary', () => {
    expect(lastMonths(3, 'UTC', new Date('2026-02-10T00:00:00Z'))).toEqual(['2025-12', '2026-01', '2026-02']);
  });

  it("uses the user's time zone for the current month", () => {
    const newYearInIndia = new Date('2026-12-31T20:00:00Z'); // 01:30 on 1 January in Kolkata
    expect(lastMonths(1, 'UTC', newYearInIndia)).toEqual(['2026-12']);
    expect(lastMonths(1, 'Asia/Kolkata', newYearInIndia)).toEqual(['2027-01']);
  });
});

describe('GET /api/dashboard', () => {
  it('is empty for a new user', async () => {
    const res = await asha.agent.get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.data.totals).toEqual({ youOwePaise: 0, youAreOwedPaise: 0, netPaise: 0 });
    expect(res.body.data.groups).toEqual([]);
    expect(res.body.data.recentExpenses).toEqual([]);
    expect(res.body.data.spending).toHaveLength(6);
    expect(res.body.data.spending.every((m) => m.totalPaise === 0)).toBe(true);
  });

  it('adds up what the user owes and is owed across groups', async () => {
    const flat = await createGroup(asha, [ben], 'Flat');
    const trip = await createGroup(ben, [asha, chen], 'Trip');
    // Flat: Asha paid 1000 for both -> Asha +500.
    await asha.agent.post(`/api/groups/${flat.id}/expenses`).send(equalExpense(asha, [asha, ben], 1000));
    // Trip: Ben paid 900 for all three -> Asha -300.
    await ben.agent.post(`/api/groups/${trip.id}/expenses`).send(equalExpense(ben, [asha, ben, chen], 900));

    const res = await asha.agent.get('/api/dashboard');

    expect(res.body.data.totals).toEqual({ youOwePaise: 300, youAreOwedPaise: 500, netPaise: 200 });
    expect(res.body.data.groups.map((g) => [g.name, g.myNetPaise])).toEqual([
      ['Trip', -300],
      ['Flat', 500],
    ]);
  });

  it("matches each group's balances endpoint", async () => {
    const flat = await createGroup(asha, [ben, chen]);
    await asha.agent.post(`/api/groups/${flat.id}/expenses`).send(equalExpense(asha, [asha, ben, chen], 1000));
    await ben.agent.post(`/api/groups/${flat.id}/expenses`).send(equalExpense(ben, [asha, chen], 555));
    await chen.agent
      .post(`/api/groups/${flat.id}/settlements`)
      .send({ from: chen.user.id, to: asha.user.id, amountPaise: 250 });

    const { balances } = (await asha.agent.get(`/api/groups/${flat.id}/balances`)).body.data;
    for (const person of [asha, ben, chen]) {
      const dash = (await person.agent.get('/api/dashboard')).body.data;
      const expected = balances.find((b) => b.user.id === person.user.id).netPaise;
      expect(dash.groups[0].myNetPaise).toBe(expected);
    }
  });

  it("sums the user's own share per month and category", async () => {
    const flat = await createGroup(asha, [ben]);
    const post = (body) => asha.agent.post(`/api/groups/${flat.id}/expenses`).send(body);
    await post(equalExpense(ben, [asha, ben], 1000, { category: 'food' }));
    await post(equalExpense(asha, [asha, ben], 300, { category: 'food' }));
    await post(equalExpense(asha, [ben], 700, { category: 'rent' })); // not Asha's share

    const { spending } = (await asha.agent.get('/api/dashboard')).body.data;
    const thisMonth = spending.at(-1);

    expect(thisMonth.month).toBe(today().slice(0, 7));
    expect(thisMonth.byCategory.food).toBe(500 + 150);
    expect(thisMonth.byCategory.rent).toBe(0);
    expect(thisMonth.totalPaise).toBe(650);
  });

  it('lists recent expenses with the user\'s share', async () => {
    const flat = await createGroup(asha, [ben], 'Flat');
    await ben.agent.post(`/api/groups/${flat.id}/expenses`).send(equalExpense(ben, [asha, ben], 401));

    const { recentExpenses } = (await asha.agent.get('/api/dashboard')).body.data;
    expect(recentExpenses).toHaveLength(1);
    expect(recentExpenses[0]).toMatchObject({
      group: { id: flat.id, name: 'Flat' },
      paidBy: { id: ben.user.id, name: 'Ben' },
      amountPaise: 401,
      mySharePaise: 201,
    });
  });

  it('rejects an unknown time zone and requires login', async () => {
    const badTz = await asha.agent.get('/api/dashboard?tz=Mars/Olympus');
    expect(badTz.status).toBe(400);
    expect(badTz.body.error.details[0].path).toBe('tz');

    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });
});
