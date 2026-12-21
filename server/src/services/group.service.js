import { GROUP_MEMBERS_MAX } from '../constants.js';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import Settlement from '../models/Settlement.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { getGroupLedger, netByGroupForUser } from './ledger.service.js';

const MEMBER_FIELDS = 'name email';

const isMember = (group, userId) => group.members.some((m) => String(m) === String(userId));

/**
 * The group with this id if `userId` is a member of it. A group the user is not
 * in gives the same 404 as one that does not exist, so ids of other people's
 * groups can't be discovered.
 */
export async function findGroupForMember(groupId, userId) {
  const group = await Group.findOne({ _id: groupId, members: userId });
  if (!group) throw ApiError.notFound('Group not found', { code: 'GROUP_NOT_FOUND' });
  return group;
}

/** The group with its members' names and emails, as the API returns it. */
export async function getGroupDetails(groupId) {
  const group = await Group.findById(groupId).populate('members', MEMBER_FIELDS);
  if (!group) throw ApiError.notFound('Group not found', { code: 'GROUP_NOT_FOUND' });
  return group.toJSON();
}

/** The user's groups, most recently active first, each with the user's net balance in it. */
export async function listGroups(userId) {
  const groups = await Group.find({ members: userId })
    .sort({ updatedAt: -1 })
    .populate('members', MEMBER_FIELDS);
  const nets = await netByGroupForUser(
    userId,
    groups.map((g) => g._id),
  );
  return groups.map((group) => ({
    ...group.toJSON(),
    memberCount: group.members.length,
    myNetPaise: nets.get(String(group._id)) ?? 0,
  }));
}

export async function createGroup(userId, { name, description, memberEmails }) {
  const emails = [...new Set(memberEmails)];
  const users = emails.length ? await User.find({ email: { $in: emails } }, { email: 1 }) : [];

  const found = new Set(users.map((u) => u.email));
  const missing = memberEmails
    .map((email, index) => ({ email, index }))
    .filter(({ email }) => !found.has(email));
  if (missing.length) {
    throw ApiError.badRequest('Some people do not have a Hisaab account yet', {
      code: 'UNKNOWN_EMAILS',
      details: missing.map(({ email, index }) => ({
        path: `memberEmails.${index}`,
        message: `No account uses ${email}. Ask them to sign up first.`,
      })),
    });
  }

  const others = users.map((u) => String(u._id)).filter((id) => id !== String(userId));
  const group = await Group.create({
    name,
    description,
    createdBy: userId,
    members: [userId, ...others],
  });
  return getGroupDetails(group._id);
}

export async function updateGroup(group, changes) {
  if (changes.name !== undefined) group.name = changes.name;
  if (changes.description !== undefined) group.description = changes.description;
  await group.save();
  return getGroupDetails(group._id);
}

export async function addMember(group, email) {
  const user = await User.findOne({ email }, { _id: 1 });
  if (!user) {
    throw ApiError.notFound('No Hisaab account uses this email. Ask them to sign up first.', {
      code: 'USER_NOT_FOUND',
      details: [{ path: 'email', message: 'has no Hisaab account' }],
    });
  }
  if (isMember(group, user._id)) {
    throw ApiError.conflict('This person is already in the group', {
      code: 'ALREADY_MEMBER',
      details: [{ path: 'email', message: 'is already in the group' }],
    });
  }

  // One atomic update, so two requests at once can't add the same person twice
  // or push the group past its size limit.
  const result = await Group.updateOne(
    { _id: group._id, [`members.${GROUP_MEMBERS_MAX - 1}`]: { $exists: false } },
    { $addToSet: { members: user._id } },
  );
  if (result.matchedCount === 0) {
    throw ApiError.conflict(`A group can have at most ${GROUP_MEMBERS_MAX} members`, {
      code: 'GROUP_FULL',
    });
  }
  return getGroupDetails(group._id);
}

/**
 * Removes a member: anyone can leave, and the creator can remove others. A
 * member who still owes or is owed money can't be removed, because their
 * balance would no longer be settled by anyone in the group. The creator can't
 * leave; they delete the group instead.
 */
export async function removeMember(group, actorId, memberId) {
  if (!isMember(group, memberId)) {
    throw ApiError.notFound('This person is not in the group', { code: 'MEMBER_NOT_FOUND' });
  }
  const creatorId = String(group.createdBy);
  if (String(actorId) !== memberId && String(actorId) !== creatorId) {
    throw ApiError.forbidden('Only the group creator can remove other members');
  }
  if (memberId === creatorId) {
    throw ApiError.conflict("The group's creator can't leave it. Delete the group instead.", {
      code: 'CREATOR_CANNOT_LEAVE',
    });
  }

  const { balances } = await getGroupLedger(group);
  const netPaise = balances.find((b) => b.user === memberId)?.netPaise ?? 0;
  if (netPaise !== 0) {
    throw ApiError.conflict('Settle up first: this person still owes or is owed money', {
      code: 'MEMBER_HAS_BALANCE',
      details: [{ path: 'userId', message: `has a balance of ${netPaise} paise` }],
    });
  }

  await Group.updateOne({ _id: group._id }, { $pull: { members: memberId } });
}

/** Deletes the group with all its expenses and settlements. Creator only. */
export async function deleteGroup(group, actorId) {
  if (String(group.createdBy) !== String(actorId)) {
    throw ApiError.forbidden('Only the group creator can delete the group');
  }
  // The group goes first: once it is gone, no request can add to it. MongoDB
  // transactions need a replica set, which a local install often isn't.
  await Group.deleteOne({ _id: group._id });
  await Promise.all([
    Expense.deleteMany({ group: group._id }),
    Settlement.deleteMany({ group: group._id }),
  ]);
}

/** Marks the group as active now, so the groups list shows recent ones first. */
export async function touchGroup(groupId) {
  await Group.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });
}
