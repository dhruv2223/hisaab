import { describe, it, expect, beforeEach } from 'vitest';
import Group from '../src/models/Group.js';
import { getGroupLedger, netByGroupForUser } from '../src/services/ledger.service.js';
import { useTestDB } from './helpers/db.js';
import { createGroup, equalExpense, signUp } from './helpers/api.js';

useTestDB();

let asha, ben, chen, group, base;

beforeEach(async () => {
  asha = await signUp('Asha');
  ben = await signUp('Ben');
  chen = await signUp('Chen');
  group = await createGroup(asha, [ben, chen]);
  base = `/api/groups/${group.id}`;
});

const pay = (who, body) => who.agent.post(`${base}/settlements`).send(body);

// The worked example: A pays 900 split equally among A, B and C; B pays 300
// split equally. Balances: A +500, B -100, C -400. Settle: C pays A 400, B pays A 100.
async function workedExample() {
  await asha.agent.post(`${base}/expenses`).send(equalExpense(asha, [asha, ben, chen], 900));
  await ben.agent.post(`${base}/expenses`).send(equalExpense(ben, [asha, ben, chen], 300));
}

describe('GET /api/groups/:groupId/balances', () => {
  it('gives everyone a zero balance in a new group', async () => {
    const res = await asha.agent.get(`${base}/balances`);
    expect(res.status).toBe(200);
    expect(res.body.data.balances.map((b) => b.netPaise)).toEqual([0, 0, 0]);
    expect(res.body.data.payments).toEqual([]);
  });

  it('works out the balances and the payments that settle them', async () => {
    await workedExample();

    const res = await chen.agent.get(`${base}/balances`);

    expect(res.body.data.balances).toEqual([
      { user: { id: asha.user.id, name: 'Asha' }, netPaise: 500, isMember: true },
      { user: { id: ben.user.id, name: 'Ben' }, netPaise: -100, isMember: true },
      { user: { id: chen.user.id, name: 'Chen' }, netPaise: -400, isMember: true },
    ]);
    expect(res.body.data.payments).toEqual([
      { from: { id: chen.user.id, name: 'Chen' }, to: { id: asha.user.id, name: 'Asha' }, amountPaise: 400 },
      { from: { id: ben.user.id, name: 'Ben' }, to: { id: asha.user.id, name: 'Asha' }, amountPaise: 100 },
    ]);
  });

  it('reaches zero for everyone after recording the suggested payments', async () => {
    await workedExample();
    const { payments } = (await asha.agent.get(`${base}/balances`)).body.data;

    for (const p of payments) {
      const res = await asha.agent
        .post(`${base}/settlements`)
        .send({ from: p.from.id, to: p.to.id, amountPaise: p.amountPaise });
      expect(res.status).toBe(201);
    }

    const after = (await asha.agent.get(`${base}/balances`)).body.data;
    expect(after.balances.every((b) => b.netPaise === 0)).toBe(true);
    expect(after.payments).toEqual([]);
  });

  it('flips the balance when someone pays back more than they owed', async () => {
    await workedExample();
    await pay(ben, { from: ben.user.id, to: asha.user.id, amountPaise: 300 });

    const { balances } = (await asha.agent.get(`${base}/balances`)).body.data;
    expect(balances.map((b) => b.netPaise)).toEqual([200, 200, -400]);
  });
});

describe('settlements', () => {
  it('records, lists and deletes a payment', async () => {
    const created = await pay(ben, {
      from: ben.user.id,
      to: asha.user.id,
      amountPaise: 2500,
      note: ' UPI ',
      date: '2026-03-01',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.settlement).toMatchObject({
      from: { id: ben.user.id, name: 'Ben' },
      to: { id: asha.user.id, name: 'Asha' },
      amountPaise: 2500,
      note: 'UPI',
      createdBy: ben.user.id,
    });

    const list = await chen.agent.get(`${base}/settlements`);
    expect(list.body.data.settlements).toHaveLength(1);

    const id = created.body.data.settlement.id;
    expect((await asha.agent.delete(`${base}/settlements/${id}`)).status).toBe(204);
    const again = await asha.agent.delete(`${base}/settlements/${id}`);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('SETTLEMENT_NOT_FOUND');
  });

  it('rejects paying yourself', async () => {
    const res = await pay(ben, { from: ben.user.id, to: ben.user.id, amountPaise: 100 });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'to', message: 'must be a different person from the payer' }]);
  });

  it('rejects someone outside the group', async () => {
    const outsider = await signUp('Outsider');
    const res = await pay(ben, { from: ben.user.id, to: outsider.user.id, amountPaise: 100 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
    expect(res.body.error.details[0].path).toBe('to');
  });

  it.each([
    [{ amountPaise: 0 }, 'amountPaise'],
    [{ amountPaise: 1.5 }, 'amountPaise'],
    [{ note: 'n'.repeat(201) }, 'note'],
  ])('rejects %j', async (overrides, path) => {
    const res = await pay(ben, { from: ben.user.id, to: asha.user.id, amountPaise: 100, ...overrides });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.path)).toContain(path);
  });
});

describe('netByGroupForUser (MongoDB aggregation)', () => {
  it('agrees with computeBalances for every member', async () => {
    await workedExample();
    await asha.agent.post(`${base}/expenses`).send({
      ...equalExpense(chen, [], 1001),
      splitType: 'percentage',
      participants: [
        { user: asha.user.id, percent: 12.5 },
        { user: ben.user.id, percent: 50 },
        { user: chen.user.id, percent: 37.5 },
      ],
    });
    await pay(chen, { from: chen.user.id, to: asha.user.id, amountPaise: 123 });

    const stored = await Group.findById(group.id);
    const { balances } = await getGroupLedger(stored);

    for (const person of [asha, ben, chen]) {
      const nets = await netByGroupForUser(person.user.id, [stored._id]);
      const expected = balances.find((b) => b.user === person.user.id).netPaise;
      expect(nets.get(group.id) ?? 0).toBe(expected);
    }
  });
});
