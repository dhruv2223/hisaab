import mongoose from 'mongoose';
import { EXPENSE_CATEGORIES } from '../constants.js';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import { netByGroupForUser } from './ledger.service.js';

const MONTHS_SHOWN = 6;
const RECENT_COUNT = 6;
// Enough to reach back past the first day of the earliest month shown.
const LOOKBACK_MS = (MONTHS_SHOWN + 1) * 31 * 24 * 60 * 60 * 1000;

/** The last `count` months as "YYYY-MM", oldest first, ending with the current month in `timeZone`. */
export function lastMonths(count, timeZone, now = new Date()) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit' })
    .format(now)
    .split('-')
    .map(Number);
  return Array.from({ length: count }, (_, i) => {
    const index = year * 12 + (month - 1) - (count - 1 - i);
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * The user's own share of spending per month and category, for the last
 * MONTHS_SHOWN months. This counts what the user consumed (their split share),
 * not what they happened to pay at the till.
 */
async function monthlySpending(me, groupIds, timeZone) {
  const months = lastMonths(MONTHS_SHOWN, timeZone);
  const rows = groupIds.length
    ? await Expense.aggregate([
        {
          $match: {
            group: { $in: groupIds },
            'splits.user': me,
            date: { $gte: new Date(Date.now() - LOOKBACK_MS) },
          },
        },
        { $unwind: '$splits' },
        { $match: { 'splits.user': me } },
        {
          $group: {
            _id: {
              month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: timeZone } },
              category: '$category',
            },
            sharePaise: { $sum: '$splits.sharePaise' },
          },
        },
      ])
    : [];

  const byMonth = new Map(
    months.map((month) => [month, Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0]))]),
  );
  for (const { _id, sharePaise } of rows) {
    const categories = byMonth.get(_id.month);
    if (categories) categories[_id.category] += sharePaise;
  }

  return months.map((month) => {
    const byCategory = byMonth.get(month);
    const totalPaise = Object.values(byCategory).reduce((sum, n) => sum + n, 0);
    return { month, totalPaise, byCategory };
  });
}

async function recentExpenses(me, groupIds) {
  const expenses = await Expense.find({ group: { $in: groupIds } })
    .sort({ date: -1, _id: -1 })
    .limit(RECENT_COUNT)
    .populate([
      { path: 'group', select: 'name' },
      { path: 'paidBy', select: 'name' },
    ])
    .lean();

  return expenses.map((e) => ({
    id: String(e._id),
    description: e.description,
    amountPaise: e.amountPaise,
    category: e.category,
    date: e.date,
    group: { id: String(e.group._id), name: e.group.name },
    paidBy: { id: String(e.paidBy._id), name: e.paidBy.name },
    mySharePaise: e.splits.find((s) => s.user.equals(me))?.sharePaise ?? 0,
  }));
}

/** Everything the dashboard shows, for one user. */
export async function getDashboard(userId, { timeZone }) {
  const me = new mongoose.Types.ObjectId(String(userId));
  const groups = await Group.find({ members: me }, { name: 1, members: 1, updatedAt: 1 })
    .sort({ updatedAt: -1 })
    .lean();
  const groupIds = groups.map((g) => g._id);

  const [nets, spending, recent] = await Promise.all([
    netByGroupForUser(me, groupIds),
    monthlySpending(me, groupIds, timeZone),
    recentExpenses(me, groupIds),
  ]);

  const groupSummaries = groups.map((g) => ({
    id: String(g._id),
    name: g.name,
    memberCount: g.members.length,
    myNetPaise: nets.get(String(g._id)) ?? 0,
  }));

  const totals = { youOwePaise: 0, youAreOwedPaise: 0 };
  for (const { myNetPaise } of groupSummaries) {
    if (myNetPaise < 0) totals.youOwePaise -= myNetPaise;
    else totals.youAreOwedPaise += myNetPaise;
  }
  totals.netPaise = totals.youAreOwedPaise - totals.youOwePaise;

  return { totals, groups: groupSummaries, spending, recentExpenses: recent };
}
