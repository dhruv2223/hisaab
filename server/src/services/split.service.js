import { SPLIT_TYPES } from '../constants.js';
import ApiError from '../utils/ApiError.js';

// Pure functions: no database, no Express. Every amount is an integer number of paise.

const BASIS_POINTS_TOTAL = 10_000; // 100% expressed in basis points (1 bp = 0.01%)

const bad = (code, message) => ApiError.badRequest(message, { code });

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

/**
 * Splits amountPaise among participants and returns [{ user, sharePaise }] in
 * the order given, with user ids as strings. The shares always add up to
 * exactly amountPaise.
 *
 *  - equal:      participants = [{ user }]
 *  - exact:      participants = [{ user, sharePaise }]
 *  - percentage: participants = [{ user, percent }]
 */
export function computeSplits({ amountPaise, splitType, participants }) {
  if (!SPLIT_TYPES.includes(splitType)) {
    throw bad('INVALID_SPLIT_TYPE', `splitType must be one of ${SPLIT_TYPES.join(', ')}`);
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw bad('INVALID_AMOUNT', 'amountPaise must be a positive whole number of paise');
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    throw bad('NO_PARTICIPANTS', 'At least one participant is required');
  }

  const users = participants.map((p, i) => {
    const user = p?.user == null ? '' : String(p.user);
    if (user.trim() === '') {
      throw bad('INVALID_PARTICIPANT', `participants[${i}] must have a user id`);
    }
    return user;
  });

  const seen = new Set();
  for (const user of users) {
    if (seen.has(user)) {
      throw bad('DUPLICATE_PARTICIPANT', `User ${user} appears more than once`);
    }
    seen.add(user);
  }

  let shares;
  if (splitType === 'equal') shares = equalShares(amountPaise, users.length);
  else if (splitType === 'exact') shares = exactShares(amountPaise, participants, users);
  else shares = percentageShares(amountPaise, participants, users);

  return users.map((user, i) => ({ user, sharePaise: shares[i] }));
}

// Everyone gets floor(amount / n); the leftover paise go one each to the
// first participants in the order given. 1000 among 3 -> 334, 333, 333.
function equalShares(amountPaise, n) {
  const base = Math.floor(amountPaise / n);
  const leftover = amountPaise % n;
  return Array.from({ length: n }, (_, i) => (i < leftover ? base + 1 : base));
}

function exactShares(amountPaise, participants, users) {
  const shares = participants.map((p, i) => {
    const share = p.sharePaise;
    if (!Number.isInteger(share) || share < 0) {
      throw bad(
        'INVALID_SHARE',
        `Share for user ${users[i]} must be a whole number of paise, 0 or more`,
      );
    }
    return share;
  });

  const total = sum(shares);
  if (total !== amountPaise) {
    throw bad(
      'SPLIT_SUM_MISMATCH',
      `Split shares add up to ${total} paise but the amount is ${amountPaise} paise`,
    );
  }
  return shares;
}

// Converts a percent (0-100, at most 2 decimal places) to integer basis points,
// or returns null if it is not one. percent * 100 is not always exact in floating
// point (33.33 * 100 === 3332.9999999999995), so it is rounded, and the rounding
// must be tiny or the percent had a third decimal place.
function toBasisPoints(percent) {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) return null;
  if (percent < 0 || percent > 100) return null;
  const scaled = percent * 100;
  const basisPoints = Math.round(scaled);
  return Math.abs(scaled - basisPoints) < 1e-6 ? basisPoints : null;
}

// Works only in integers: share_i = floor(amount * bp_i / 10000). The paise lost
// to flooring go one each to the participants with the largest remainders
// (amount * bp_i % 10000), ties broken by the order given. A participant with
// remainder 0 (for example 0%) never gets one: the remainders add up to
// leftover * 10000 and each is below 10000, so leftover is smaller than the
// number of non-zero remainders.
function percentageShares(amountPaise, participants, users) {
  const basisPoints = participants.map((p, i) => {
    const bp = toBasisPoints(p.percent);
    if (bp === null) {
      throw bad(
        'INVALID_PERCENT',
        `Percent for user ${users[i]} must be a number from 0 to 100 with at most 2 decimal places`,
      );
    }
    return bp;
  });

  const totalBasisPoints = sum(basisPoints);
  if (totalBasisPoints !== BASIS_POINTS_TOTAL) {
    throw bad(
      'PERCENT_SUM_MISMATCH',
      `Percentages add up to ${totalBasisPoints / 100} but must add up to exactly 100`,
    );
  }

  // Amounts are capped at AMOUNT_PAISE.MAX (1e9) by the validators and bp <= 1e4,
  // so amount * bp stays far below 2^53 and every step here is exact.
  const raws = basisPoints.map((bp) => amountPaise * bp);
  const remainders = raws.map((raw) => raw % BASIS_POINTS_TOTAL);
  const shares = raws.map((raw, i) => (raw - remainders[i]) / BASIS_POINTS_TOTAL);
  const leftover = amountPaise - sum(shares);

  const byRemainder = remainders
    .map((remainder, index) => ({ remainder, index }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let k = 0; k < leftover; k += 1) {
    shares[byRemainder[k].index] += 1;
  }
  return shares;
}
