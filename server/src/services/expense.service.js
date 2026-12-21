import Expense from '../models/Expense.js';
import ApiError from '../utils/ApiError.js';
import { touchGroup } from './group.service.js';
import { computeSplits } from './split.service.js';

const POPULATE = [
  { path: 'paidBy', select: 'name' },
  { path: 'splits.user', select: 'name' },
];

/**
 * The rules that need the group: the payer and everyone in the split must be
 * members. The schema can't check these, because they span two collections.
 */
function assertMembers(group, { paidBy, participants }) {
  const members = new Set(group.members.map(String));

  if (!members.has(paidBy)) {
    throw ApiError.badRequest('The person who paid must be in this group', {
      code: 'PAYER_NOT_MEMBER',
      details: [{ path: 'paidBy', message: 'must be a member of this group' }],
    });
  }

  const outsiders = participants
    .map((p, index) => ({ user: p.user, index }))
    .filter(({ user }) => !members.has(user));
  if (outsiders.length) {
    throw ApiError.badRequest('Everyone in the split must be in this group', {
      code: 'PARTICIPANT_NOT_MEMBER',
      details: outsiders.map(({ index }) => ({
        path: `participants.${index}.user`,
        message: 'must be a member of this group',
      })),
    });
  }
}

/** Turns a validated request body into the fields stored on an Expense. */
function toExpenseFields(group, input) {
  assertMembers(group, input);
  const splits = computeSplits({
    amountPaise: input.amountPaise,
    splitType: input.splitType,
    participants: input.participants,
  });
  if (input.splitType === 'percentage') {
    splits.forEach((split, i) => {
      split.percent = input.participants[i].percent;
    });
  }
  return {
    description: input.description,
    amountPaise: input.amountPaise,
    paidBy: input.paidBy,
    category: input.category,
    date: input.date,
    splitType: input.splitType,
    splits,
  };
}

async function findExpense(group, expenseId) {
  const expense = await Expense.findOne({ _id: expenseId, group: group._id });
  if (!expense) throw ApiError.notFound('Expense not found', { code: 'EXPENSE_NOT_FOUND' });
  return expense;
}

async function toResponse(expense) {
  await expense.populate(POPULATE);
  return expense.toJSON();
}

/** A page of the group's expenses, newest first. */
export async function listExpenses(group, { page, limit, category }) {
  const filter = { group: group._id, ...(category && { category }) };
  const [expenses, total] = await Promise.all([
    Expense.find(filter)
      .sort({ date: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(POPULATE),
    Expense.countDocuments(filter),
  ]);
  return {
    expenses: expenses.map((e) => e.toJSON()),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getExpense(group, expenseId) {
  return toResponse(await findExpense(group, expenseId));
}

export async function createExpense(group, userId, input) {
  const expense = await Expense.create({
    ...toExpenseFields(group, input),
    group: group._id,
    createdBy: userId,
  });
  await touchGroup(group._id);
  return toResponse(expense);
}

/** Replaces the expense's fields (the request carries the whole expense). */
export async function updateExpense(group, expenseId, input) {
  const expense = await findExpense(group, expenseId);
  expense.set(toExpenseFields(group, input));
  await expense.save();
  await touchGroup(group._id);
  return toResponse(expense);
}

export async function deleteExpense(group, expenseId) {
  const expense = await findExpense(group, expenseId);
  await expense.deleteOne();
  await touchGroup(group._id);
}
