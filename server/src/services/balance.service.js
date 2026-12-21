// Pure functions: no database, no Express. Every amount is an integer number of
// paise, and user ids are compared as strings (so ObjectIds work too).

/**
 * Net balance of everyone in a group: [{ user, netPaise }].
 * Positive netPaise means the group owes this user; negative means this user
 * owes the group. Members come first, in memberIds order; anyone else who
 * appears in an expense or settlement (for example someone who left) follows,
 * in order of first appearance. The balances always add up to zero.
 */
export function computeBalances({ memberIds = [], expenses = [], settlements = [] }) {
  const net = new Map(); // a Map keeps insertion order, which gives the output order
  const add = (user, paise) => {
    const id = String(user);
    net.set(id, (net.get(id) ?? 0) + paise);
  };

  for (const id of memberIds) add(id, 0);

  for (const expense of expenses) {
    add(expense.paidBy, expense.amountPaise);
    for (const split of expense.splits) add(split.user, -split.sharePaise);
  }

  // Paying someone back reduces what you owe (from goes up) and what you are
  // owed (to goes down).
  for (const settlement of settlements) {
    add(settlement.from, settlement.amountPaise);
    add(settlement.to, -settlement.amountPaise);
  }

  return Array.from(net, ([user, netPaise]) => ({ user, netPaise }));
}

// The entry with the largest amount; equal amounts go to the smaller user id.
function largest(entries) {
  return entries.reduce((best, e) =>
    e.amount > best.amount || (e.amount === best.amount && e.user < best.user) ? e : best,
  );
}

/**
 * The payments that settle everyone: [{ from, to, amountPaise }].
 *
 * Greedy: repeatedly the person who owes the most pays the person who is owed
 * the most, the smaller of the two amounts. Ties are broken by user id, so the
 * output is deterministic. Each payment brings at least one of the two to zero,
 * and the last payment brings both to zero, so there are at most
 * (number of people with a non-zero balance - 1) payments.
 *
 * This does not always find the fewest possible payments. That problem is
 * NP-hard (it amounts to splitting people into as many groups as possible whose
 * balances add up to zero, each group settling on its own), so we take the
 * simple, predictable bound instead.
 *
 * Throws a plain Error if the balances are not integers or do not add up to
 * zero: that is a programming bug, not a user error.
 */
export function simplifyDebts(balances) {
  const seen = new Set();
  let total = 0;
  for (const { user, netPaise } of balances) {
    if (!Number.isInteger(netPaise)) {
      throw new Error(`simplifyDebts: netPaise for user ${user} is not an integer`);
    }
    const id = String(user);
    if (seen.has(id)) throw new Error(`simplifyDebts: user ${id} appears more than once`);
    seen.add(id);
    total += netPaise;
  }
  if (total !== 0) {
    throw new Error(`simplifyDebts: balances add up to ${total} paise, not 0`);
  }

  // amount is always positive: what a debtor owes, or what a creditor is owed.
  const debtors = [];
  const creditors = [];
  for (const { user, netPaise } of balances) {
    if (netPaise < 0) debtors.push({ user: String(user), amount: -netPaise });
    else if (netPaise > 0) creditors.push({ user: String(user), amount: netPaise });
  }

  const payments = [];
  // Both lists empty out together, because their totals are always equal.
  while (debtors.length > 0) {
    const debtor = largest(debtors);
    const creditor = largest(creditors);
    const amountPaise = Math.min(debtor.amount, creditor.amount);

    payments.push({ from: debtor.user, to: creditor.user, amountPaise });
    debtor.amount -= amountPaise;
    creditor.amount -= amountPaise;
    if (debtor.amount === 0) debtors.splice(debtors.indexOf(debtor), 1);
    if (creditor.amount === 0) creditors.splice(creditors.indexOf(creditor), 1);
  }
  return payments;
}
