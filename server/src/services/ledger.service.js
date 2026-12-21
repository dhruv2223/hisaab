import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import User from '../models/User.js';
import { computeBalances, simplifyDebts } from './balance.service.js';

// Balances read from the database. The arithmetic lives in the pure functions
// of balance.service.js; this file only loads what they need.

/** Every member's net balance in one group, and the payments that settle it. */
export async function getGroupLedger(group) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }, { paidBy: 1, amountPaise: 1, splits: 1 }).lean(),
    Settlement.find({ group: group._id }, { from: 1, to: 1, amountPaise: 1 }).lean(),
  ]);
  const memberIds = group.members.map(String);
  const balances = computeBalances({ memberIds, expenses, settlements });
  return { memberIds, balances, payments: simplifyDebts(balances) };
}

/** The group's balances and suggested payments, with names, for the API. */
export async function getGroupBalances(group) {
  const { memberIds, balances, payments } = await getGroupLedger(group);

  // Includes people who have left but still appear in old expenses.
  const users = await User.find({ _id: { $in: balances.map((b) => b.user) } }, { name: 1 }).lean();
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  const person = (id) => ({ id, name: names.get(id) ?? 'Former member' });
  const members = new Set(memberIds);

  return {
    balances: balances.map((b) => ({
      user: person(b.user),
      netPaise: b.netPaise,
      isMember: members.has(b.user),
    })),
    payments: payments.map((p) => ({
      from: person(p.from),
      to: person(p.to),
      amountPaise: p.amountPaise,
    })),
  };
}

/**
 * One user's net balance in each of the given groups, as Map(groupId -> netPaise),
 * worked out by MongoDB rather than by loading every expense.
 *
 * Per expense: what the user paid minus their own share. Per settlement: plus
 * what they paid back, minus what they were paid. Groups where the user has no
 * expenses or settlements are absent (their balance is 0). Agrees with
 * computeBalances; tests/ledger.test.js checks the two against each other.
 */
export async function netByGroupForUser(userId, groupIds) {
  if (groupIds.length === 0) return new Map();
  const me = new mongoose.Types.ObjectId(String(userId));
  const inGroups = { $in: groupIds };

  const [fromExpenses, fromSettlements] = await Promise.all([
    Expense.aggregate([
      { $match: { group: inGroups, $or: [{ paidBy: me }, { 'splits.user': me }] } },
      {
        $project: {
          group: 1,
          net: {
            $subtract: [
              { $cond: [{ $eq: ['$paidBy', me] }, '$amountPaise', 0] },
              {
                $sum: {
                  $map: {
                    input: { $filter: { input: '$splits', as: 's', cond: { $eq: ['$$s.user', me] } } },
                    as: 's',
                    in: '$$s.sharePaise',
                  },
                },
              },
            ],
          },
        },
      },
      { $group: { _id: '$group', netPaise: { $sum: '$net' } } },
    ]),
    Settlement.aggregate([
      { $match: { group: inGroups, $or: [{ from: me }, { to: me }] } },
      {
        $group: {
          _id: '$group',
          netPaise: {
            $sum: { $cond: [{ $eq: ['$from', me] }, '$amountPaise', { $multiply: ['$amountPaise', -1] }] },
          },
        },
      },
    ]),
  ]);

  const nets = new Map();
  for (const { _id, netPaise } of [...fromExpenses, ...fromSettlements]) {
    const id = String(_id);
    nets.set(id, (nets.get(id) ?? 0) + netPaise);
  }
  return nets;
}
