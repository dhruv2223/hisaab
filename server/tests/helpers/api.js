import request from 'supertest';
import app from '../../src/app.js';

let counter = 0;

/**
 * Registers a new user and returns a Supertest agent that keeps their auth
 * cookie, plus the user. Each call makes a different user.
 */
export async function signUp(name = 'Test User') {
  counter += 1;
  const agent = request.agent(app);
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}.${counter}@example.com`;
  const res = await agent.post('/api/auth/register').send({ name, email, password: 'Password123' });
  if (res.status !== 201) throw new Error(`signUp failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.data.user };
}

/** Creates a group as `owner` with the given other users as members. */
export async function createGroup(owner, others = [], name = 'Flat 402') {
  const res = await owner.agent
    .post('/api/groups')
    .send({ name, memberEmails: others.map((o) => o.user.email) });
  if (res.status !== 201) throw new Error(`createGroup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.group;
}

export const today = () => new Date().toISOString().slice(0, 10);

/** An equal-split expense body: `payer` paid `amountPaise`, shared by `people`. */
export const equalExpense = (payer, people, amountPaise, overrides = {}) => ({
  description: 'Groceries',
  amountPaise,
  paidBy: payer.user.id,
  category: 'groceries',
  date: today(),
  splitType: 'equal',
  participants: people.map((p) => ({ user: p.user.id })),
  ...overrides,
});

export { app, request };
