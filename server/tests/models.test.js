import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Group from '../src/models/Group.js';
import Expense from '../src/models/Expense.js';
import Settlement from '../src/models/Settlement.js';

// validate() runs the schema validators without a database connection.
// (validateSync() is deprecated as of Mongoose 9 and goes away in 10.)

const oid = () => new mongoose.Types.ObjectId();

async function errorsOf(doc) {
  try {
    await doc.validate();
    return {};
  } catch (err) {
    if (!(err instanceof mongoose.Error.ValidationError)) throw err;
    return err.errors;
  }
}

describe('User model', () => {
  const valid = (overrides = {}) =>
    new User({ name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'hash', ...overrides });

  it('accepts a valid user', async () => {
    expect(await errorsOf(valid())).toEqual({});
  });

  it('rejects a bad email', async () => {
    expect((await errorsOf(valid({ email: 'not-an-email' }))).email).toBeDefined();
  });

  it('rejects a 1-character name', async () => {
    expect((await errorsOf(valid({ name: 'A' }))).name).toBeDefined();
  });

  it('lowercases and trims the email', () => {
    expect(valid({ email: '  Asha@Example.COM ' }).email).toBe('asha@example.com');
  });

  it('toJSON exposes id and hides _id, __v and passwordHash', () => {
    const user = valid();
    const json = user.toJSON();

    expect(json.id).toBe(user._id.toString());
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
    expect(json).not.toHaveProperty('passwordHash');
    expect(json.email).toBe('asha@example.com');
  });
});

describe('Group model', () => {
  const creator = oid();
  const valid = (overrides = {}) =>
    new Group({ name: 'Flat 402', createdBy: creator, members: [creator, oid()], ...overrides });

  it('accepts a valid group', async () => {
    expect(await errorsOf(valid())).toEqual({});
  });

  it('rejects duplicate members', async () => {
    const other = oid();
    const errors = await errorsOf(valid({ members: [creator, other, other] }));
    expect(errors.members?.message).toMatch(/duplicates/);
  });

  it('rejects an empty members array', async () => {
    const errors = await errorsOf(valid({ members: [] }));
    expect(errors.members?.message).toMatch(/at least 1 member/);
  });

  it('rejects members that do not include the creator', async () => {
    const errors = await errorsOf(valid({ members: [oid()] }));
    expect(errors.members?.message).toMatch(/creator/);
  });

  it('toJSON exposes id and hides _id and __v', () => {
    const json = valid().toJSON();
    expect(typeof json.id).toBe('string');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });
});

describe('Expense model', () => {
  const [a, b, c] = [oid(), oid(), oid()];
  const valid = (overrides = {}) =>
    new Expense({
      group: oid(),
      description: 'Groceries',
      amountPaise: 1000,
      paidBy: a,
      splitType: 'equal',
      splits: [
        { user: a, sharePaise: 334 },
        { user: b, sharePaise: 333 },
        { user: c, sharePaise: 333 },
      ],
      createdBy: a,
      ...overrides,
    });

  it('accepts 1000 paise split among 3 users as 334, 333, 333', async () => {
    const expense = valid();
    expect(await errorsOf(expense)).toEqual({});
    expect(expense.category).toBe('other');
    expect(expense.date).toBeInstanceOf(Date);
  });

  it.each([0, 10.5, -5])('rejects amountPaise of %s', async (amountPaise) => {
    expect((await errorsOf(valid({ amountPaise }))).amountPaise).toBeDefined();
  });

  it('rejects splits that do not add up to amountPaise', async () => {
    const errors = await errorsOf(
      valid({
        splits: [
          { user: a, sharePaise: 333 },
          { user: b, sharePaise: 333 },
          { user: c, sharePaise: 333 },
        ],
      }),
    );
    expect(errors.splits?.message).toMatch(/add up/);
  });

  it('rejects a user repeated in splits', async () => {
    const errors = await errorsOf(
      valid({
        splits: [
          { user: a, sharePaise: 500 },
          { user: a, sharePaise: 500 },
        ],
      }),
    );
    expect(errors.splits?.message).toMatch(/more than once/);
  });

  it('rejects an unknown category and split type', async () => {
    const errors = await errorsOf(valid({ category: 'gambling', splitType: 'shares' }));
    expect(errors.category).toBeDefined();
    expect(errors.splitType).toBeDefined();
  });
});

describe('Settlement model', () => {
  const [a, b] = [oid(), oid()];
  const valid = (overrides = {}) =>
    new Settlement({ group: oid(), from: a, to: b, amountPaise: 5000, createdBy: a, ...overrides });

  it('accepts a valid settlement', async () => {
    expect(await errorsOf(valid())).toEqual({});
  });

  it('rejects from equal to to', async () => {
    expect((await errorsOf(valid({ to: a }))).to?.message).toMatch(/different users/);
  });

  it('rejects amountPaise of 0', async () => {
    expect((await errorsOf(valid({ amountPaise: 0 }))).amountPaise).toBeDefined();
  });
});
