import Settlement from '../models/Settlement.js';
import ApiError from '../utils/ApiError.js';
import { touchGroup } from './group.service.js';

const POPULATE = [
  { path: 'from', select: 'name' },
  { path: 'to', select: 'name' },
];

function assertMembers(group, { from, to }) {
  const members = new Set(group.members.map(String));
  const details = [
    !members.has(from) && { path: 'from', message: 'must be a member of this group' },
    !members.has(to) && { path: 'to', message: 'must be a member of this group' },
  ].filter(Boolean);
  if (details.length) {
    throw ApiError.badRequest('Both people must be in this group', { code: 'NOT_A_MEMBER', details });
  }
}

export async function listSettlements(group) {
  const settlements = await Settlement.find({ group: group._id })
    .sort({ date: -1, _id: -1 })
    .populate(POPULATE);
  return settlements.map((s) => s.toJSON());
}

/**
 * Records that `from` paid `to`. Any amount is allowed, including more than
 * was owed: then the balance flips and the other person owes the difference.
 */
export async function createSettlement(group, userId, input) {
  assertMembers(group, input);
  const settlement = await Settlement.create({
    group: group._id,
    from: input.from,
    to: input.to,
    amountPaise: input.amountPaise,
    note: input.note,
    ...(input.date && { date: input.date }),
    createdBy: userId,
  });
  await touchGroup(group._id);
  await settlement.populate(POPULATE);
  return settlement.toJSON();
}

export async function deleteSettlement(group, settlementId) {
  const result = await Settlement.deleteOne({ _id: settlementId, group: group._id });
  if (result.deletedCount === 0) {
    throw ApiError.notFound('Payment not found', { code: 'SETTLEMENT_NOT_FOUND' });
  }
  await touchGroup(group._id);
}
