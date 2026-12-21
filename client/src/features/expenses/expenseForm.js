import { formatPaise, MAX_AMOUNT_PAISE, paiseToInput, parsePercent, parseRupees, previewEqualShares } from '../../lib/money.js';
import { toDateInput, todayInput } from '../../lib/dates.js';

// The expense form's state, its checks and the request body it produces. Pure
// functions, so the rules can be tested without rendering anything.
//
// The client checks what it can (to answer instantly); the server checks it all
// again, and its answer always wins.

export const DESCRIPTION_MAX = 100;

/** Form values for a new expense: paid by me, split equally among everyone. */
export function emptyValues(members, me) {
  return {
    description: '',
    amount: '',
    paidBy: me,
    category: 'other',
    date: todayInput(),
    splitType: 'equal',
    included: Object.fromEntries(members.map((m) => [m.id, true])),
    shares: Object.fromEntries(members.map((m) => [m.id, ''])),
    percents: Object.fromEntries(members.map((m) => [m.id, ''])),
  };
}

/** Form values filled in from a saved expense, for editing. */
export function valuesFromExpense(expense, members) {
  const byUser = new Map(expense.splits.map((s) => [s.user.id, s]));
  return {
    description: expense.description,
    amount: paiseToInput(expense.amountPaise),
    paidBy: expense.paidBy.id,
    category: expense.category,
    date: toDateInput(expense.date),
    splitType: expense.splitType,
    included: Object.fromEntries(members.map((m) => [m.id, byUser.has(m.id)])),
    shares: Object.fromEntries(
      members.map((m) => [m.id, byUser.has(m.id) ? paiseToInput(byUser.get(m.id).sharePaise) : '']),
    ),
    percents: Object.fromEntries(
      members.map((m) => [m.id, byUser.get(m.id)?.percent != null ? String(byUser.get(m.id).percent) : '']),
    ),
  };
}

/**
 * The people in the split, as the API wants them, plus any problem with them.
 * Exact and percentage splits include only the people given an amount or percent.
 */
function participantsFor(values, members, amountPaise) {
  const { splitType } = values;

  if (splitType === 'equal') {
    const participants = members.filter((m) => values.included[m.id]).map((m) => ({ user: m.id }));
    return { participants, error: participants.length ? null : 'Choose at least one person to split with' };
  }

  if (splitType === 'exact') {
    const participants = [];
    for (const m of members) {
      const text = values.shares[m.id]?.trim();
      if (!text) continue;
      const sharePaise = parseRupees(text);
      if (sharePaise === null) return { participants, error: `${m.name}'s amount isn't a valid amount` };
      if (sharePaise > 0) participants.push({ user: m.id, sharePaise });
    }
    if (!participants.length) return { participants, error: 'Enter an amount for at least one person' };
    const assigned = participants.reduce((sum, p) => sum + p.sharePaise, 0);
    if (amountPaise !== null && assigned !== amountPaise) {
      const gap = amountPaise - assigned;
      return {
        participants,
        error:
          gap > 0
            ? `${formatPaise(gap)} still to assign: the amounts must add up to ${formatPaise(amountPaise)}`
            : `The amounts add up to ${formatPaise(assigned)}, ${formatPaise(-gap)} more than the total`,
      };
    }
    return { participants, error: null };
  }

  // percentage
  const participants = [];
  let totalBasisPoints = 0;
  for (const m of members) {
    const text = values.percents[m.id]?.trim();
    if (!text) continue;
    const basisPoints = parsePercent(text);
    if (basisPoints === null) {
      return { participants, error: `${m.name}'s percent must be 0 to 100, with at most 2 decimals` };
    }
    if (basisPoints > 0) {
      participants.push({ user: m.id, percent: basisPoints / 100 });
      totalBasisPoints += basisPoints;
    }
  }
  if (!participants.length) return { participants, error: 'Enter a percent for at least one person' };
  if (totalBasisPoints !== 10_000) {
    return { participants, error: `The percents add up to ${totalBasisPoints / 100}%, not 100%` };
  }
  return { participants, error: null };
}

/** Checks the form; returns { errors, body }. `body` is null while there are errors. */
export function buildExpense(values, members) {
  const errors = {};

  const description = values.description.trim();
  if (!description) errors.description = 'Say what the expense was for';
  else if (description.length > DESCRIPTION_MAX) {
    errors.description = `Keep the description to ${DESCRIPTION_MAX} characters`;
  }

  const amountPaise = parseRupees(values.amount);
  if (!values.amount.trim()) errors.amount = 'Enter the amount';
  else if (amountPaise === null) errors.amount = 'Enter an amount like 450 or 450.50';
  else if (amountPaise <= 0) errors.amount = 'The amount must be more than ₹0';
  else if (amountPaise > MAX_AMOUNT_PAISE) errors.amount = `The amount can be at most ${formatPaise(MAX_AMOUNT_PAISE)}`;

  if (!members.some((m) => m.id === values.paidBy)) errors.paidBy = 'Choose who paid';

  if (!values.date) errors.date = 'Choose the date';
  else if (values.date > todayInput()) errors.date = "The date can't be in the future";

  const validAmount = errors.amount ? null : amountPaise;
  const { participants, error } = participantsFor(values, members, validAmount);
  if (error) errors.participants = error;

  if (Object.keys(errors).length) return { errors, body: null };
  return {
    errors,
    body: {
      description,
      amountPaise,
      paidBy: values.paidBy,
      category: values.category,
      date: values.date,
      splitType: values.splitType,
      participants,
    },
  };
}

/** A one-line summary of the split as typed so far, shown under the people. */
export function splitSummary(values, members) {
  const amountPaise = parseRupees(values.amount);
  if (values.splitType === 'equal') {
    const count = members.filter((m) => values.included[m.id]).length;
    if (!count || !amountPaise) return count ? `Split among ${count}` : '';
    const shares = previewEqualShares(amountPaise, count);
    const low = shares.at(-1);
    const high = shares[0];
    return low === high
      ? `${formatPaise(low)} each for ${count}`
      : `${formatPaise(low)}–${formatPaise(high)} each for ${count} (the odd paise go to the first people)`;
  }
  if (values.splitType === 'exact') {
    const assigned = members.reduce((sum, m) => sum + (parseRupees(values.shares[m.id]) ?? 0), 0);
    return amountPaise ? `${formatPaise(assigned)} of ${formatPaise(amountPaise)} assigned` : '';
  }
  const total = members.reduce((sum, m) => sum + (parsePercent(values.percents[m.id]) ?? 0), 0);
  return `${total / 100}% of 100% assigned`;
}

/** Server detail paths -> form fields. */
export function fieldForPath(path) {
  if (path === 'amountPaise') return 'amount';
  if (path.startsWith('participants') || path === 'splitType') return 'participants';
  if (['description', 'paidBy', 'category', 'date'].includes(path)) return path;
  return undefined;
}

// computeSplits' errors are about the people in the split, but carry no details.
export const SPLIT_ERROR_CODES = new Set([
  'SPLIT_SUM_MISMATCH',
  'PERCENT_SUM_MISMATCH',
  'INVALID_SHARE',
  'INVALID_PERCENT',
  'DUPLICATE_PARTICIPANT',
  'NO_PARTICIPANTS',
  'INVALID_PARTICIPANT',
]);
