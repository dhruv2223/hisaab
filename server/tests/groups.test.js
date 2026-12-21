import { describe, it, expect, beforeEach } from 'vitest';
import Expense from '../src/models/Expense.js';
import Group from '../src/models/Group.js';
import Settlement from '../src/models/Settlement.js';
import { useTestDB } from './helpers/db.js';
import { app, createGroup, equalExpense, request, signUp } from './helpers/api.js';

useTestDB();

let asha, ben, chen, outsider;

beforeEach(async () => {
  asha = await signUp('Asha');
  ben = await signUp('Ben');
  chen = await signUp('Chen');
  outsider = await signUp('Outsider');
});

const memberIds = (group) => group.members.map((m) => m.id).sort();

describe('POST /api/groups', () => {
  it('creates a group with the creator and the listed people as members', async () => {
    const res = await asha.agent
      .post('/api/groups')
      .send({ name: '  Flat 402 ', description: 'Rent and bills', memberEmails: [ben.user.email.toUpperCase()] });

    expect(res.status).toBe(201);
    const { group } = res.body.data;
    expect(group.name).toBe('Flat 402');
    expect(group.description).toBe('Rent and bills');
    expect(group.createdBy).toBe(asha.user.id);
    expect(memberIds(group)).toEqual([asha.user.id, ben.user.id].sort());
    expect(group.members[0]).toEqual({ id: asha.user.id, name: 'Asha', email: asha.user.email });
    expect(JSON.stringify(group)).not.toMatch(/passwordHash|_id|__v/);
  });

  it('ignores the creator and repeats in memberEmails', async () => {
    const res = await asha.agent
      .post('/api/groups')
      .send({ name: 'Trip', memberEmails: [asha.user.email, ben.user.email, ben.user.email] });
    expect(res.status).toBe(201);
    expect(res.body.data.group.members).toHaveLength(2);
  });

  it('rejects emails without an account, naming each one, and creates nothing', async () => {
    const res = await asha.agent
      .post('/api/groups')
      .send({ name: 'Trip', memberEmails: [ben.user.email, 'nobody@example.com'] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_EMAILS');
    expect(res.body.error.details).toEqual([
      { path: 'memberEmails.1', message: expect.stringContaining('nobody@example.com') },
    ]);
    expect(await Group.countDocuments()).toBe(0);
  });

  it.each([
    [{ name: 'x' }, 'name'],
    [{ name: 'Trip', memberEmails: ['not-an-email'] }, 'memberEmails.0'],
    [{ name: 'Trip', description: 'd'.repeat(201) }, 'description'],
    [{ name: 'Trip', isAdmin: true }, 'body'],
  ])('rejects an invalid body %j', async (body, path) => {
    const res = await asha.agent.post('/api/groups').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.path)).toContain(path);
  });

  it('requires login', async () => {
    const res = await request(app).post('/api/groups').send({ name: 'Trip' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/groups', () => {
  it("lists only the user's groups, each with their net balance", async () => {
    const flat = await createGroup(asha, [ben], 'Flat');
    await createGroup(ben, [chen], 'Ben and Chen');
    await asha.agent.post(`/api/groups/${flat.id}/expenses`).send(equalExpense(asha, [asha, ben], 1000));

    const res = await asha.agent.get('/api/groups');

    expect(res.status).toBe(200);
    expect(res.body.data.groups).toHaveLength(1);
    expect(res.body.data.groups[0]).toMatchObject({ name: 'Flat', memberCount: 2, myNetPaise: 500 });
  });

  it('lists the most recently active group first', async () => {
    const first = await createGroup(asha, [], 'First');
    await createGroup(asha, [], 'Second');
    await asha.agent.post(`/api/groups/${first.id}/expenses`).send(equalExpense(asha, [asha], 100));

    const res = await asha.agent.get('/api/groups');
    expect(res.body.data.groups.map((g) => g.name)).toEqual(['First', 'Second']);
  });
});

describe('GET /api/groups/:groupId', () => {
  it('returns the group to a member', async () => {
    const group = await createGroup(asha, [ben]);
    const res = await ben.agent.get(`/api/groups/${group.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.group.id).toBe(group.id);
  });

  it('gives a non-member the same 404 as a missing group', async () => {
    const group = await createGroup(asha, [ben]);
    const notMember = await outsider.agent.get(`/api/groups/${group.id}`);
    const missing = await asha.agent.get('/api/groups/000000000000000000000000');

    expect(notMember.status).toBe(404);
    expect(notMember.body).toEqual(missing.body);
    expect(notMember.body.error.code).toBe('GROUP_NOT_FOUND');
  });

  it('rejects a malformed id with 400', async () => {
    const res = await asha.agent.get('/api/groups/not-an-id');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });
});

describe('PATCH /api/groups/:groupId', () => {
  it('renames the group', async () => {
    const group = await createGroup(asha, [ben]);
    const res = await ben.agent.patch(`/api/groups/${group.id}`).send({ name: 'Flat 9' });
    expect(res.status).toBe(200);
    expect(res.body.data.group.name).toBe('Flat 9');
  });

  it('rejects an empty change', async () => {
    const group = await createGroup(asha);
    const res = await asha.agent.patch(`/api/groups/${group.id}`).send({});
    expect(res.status).toBe(400);
  });
});

describe('members', () => {
  it('adds a member by email', async () => {
    const group = await createGroup(asha, [ben]);
    const res = await ben.agent.post(`/api/groups/${group.id}/members`).send({ email: chen.user.email });
    expect(res.status).toBe(201);
    expect(memberIds(res.body.data.group)).toContain(chen.user.id);
  });

  it('rejects an unknown email with 404 and an existing member with 409', async () => {
    const group = await createGroup(asha, [ben]);
    const unknown = await asha.agent.post(`/api/groups/${group.id}/members`).send({ email: 'x@example.com' });
    const again = await asha.agent.post(`/api/groups/${group.id}/members`).send({ email: ben.user.email });

    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('USER_NOT_FOUND');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_MEMBER');
  });

  it('adds a person only once when two requests race', async () => {
    const group = await createGroup(asha);
    await Promise.all([
      asha.agent.post(`/api/groups/${group.id}/members`).send({ email: ben.user.email }),
      asha.agent.post(`/api/groups/${group.id}/members`).send({ email: ben.user.email }),
    ]);
    const stored = await Group.findById(group.id);
    expect(stored.members.map(String)).toEqual([asha.user.id, ben.user.id]);
  });

  it('lets a member with a zero balance leave', async () => {
    const group = await createGroup(asha, [ben]);
    const res = await ben.agent.delete(`/api/groups/${group.id}/members/${ben.user.id}`);
    expect(res.status).toBe(204);
    expect((await ben.agent.get(`/api/groups/${group.id}`)).status).toBe(404);
  });

  it('refuses to remove someone who still owes money, until they settle up', async () => {
    const group = await createGroup(asha, [ben]);
    await asha.agent.post(`/api/groups/${group.id}/expenses`).send(equalExpense(asha, [asha, ben], 1000));

    const owing = await asha.agent.delete(`/api/groups/${group.id}/members/${ben.user.id}`);
    expect(owing.status).toBe(409);
    expect(owing.body.error.code).toBe('MEMBER_HAS_BALANCE');

    await ben.agent
      .post(`/api/groups/${group.id}/settlements`)
      .send({ from: ben.user.id, to: asha.user.id, amountPaise: 500 });
    const settled = await asha.agent.delete(`/api/groups/${group.id}/members/${ben.user.id}`);
    expect(settled.status).toBe(204);
  });

  it('only lets the creator remove other people', async () => {
    const group = await createGroup(asha, [ben, chen]);
    const res = await ben.agent.delete(`/api/groups/${group.id}/members/${chen.user.id}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it("doesn't let the creator leave", async () => {
    const group = await createGroup(asha, [ben]);
    const res = await asha.agent.delete(`/api/groups/${group.id}/members/${asha.user.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CREATOR_CANNOT_LEAVE');
  });

  it('gives 404 for someone not in the group', async () => {
    const group = await createGroup(asha, [ben]);
    const res = await asha.agent.delete(`/api/groups/${group.id}/members/${outsider.user.id}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEMBER_NOT_FOUND');
  });
});

describe('DELETE /api/groups/:groupId', () => {
  it('deletes the group with its expenses and settlements, for the creator only', async () => {
    const group = await createGroup(asha, [ben]);
    await asha.agent.post(`/api/groups/${group.id}/expenses`).send(equalExpense(asha, [asha, ben], 1000));
    await ben.agent
      .post(`/api/groups/${group.id}/settlements`)
      .send({ from: ben.user.id, to: asha.user.id, amountPaise: 200 });

    const byMember = await ben.agent.delete(`/api/groups/${group.id}`);
    expect(byMember.status).toBe(403);

    const byCreator = await asha.agent.delete(`/api/groups/${group.id}`);
    expect(byCreator.status).toBe(204);
    expect(await Group.countDocuments()).toBe(0);
    expect(await Expense.countDocuments()).toBe(0);
    expect(await Settlement.countDocuments()).toBe(0);
  });
});
