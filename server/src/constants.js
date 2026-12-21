// Shared domain values, used by the Mongoose schemas and by the request
// validators. Every money amount is an integer number of paise (1 rupee = 100 paise).

export const EXPENSE_CATEGORIES = Object.freeze([
  'food',
  'groceries',
  'rent',
  'utilities',
  'travel',
  'entertainment',
  'other',
]);
export const DEFAULT_EXPENSE_CATEGORY = 'other';

export const SPLIT_TYPES = Object.freeze(['equal', 'exact', 'percentage']);

export const USER_NAME = Object.freeze({ MIN: 2, MAX: 50 });
export const GROUP_NAME = Object.freeze({ MIN: 2, MAX: 60 });
export const GROUP_DESCRIPTION_MAX = 200;
export const EXPENSE_DESCRIPTION = Object.freeze({ MIN: 1, MAX: 100 });
export const SETTLEMENT_NOTE_MAX = 200;

export const AMOUNT_PAISE = Object.freeze({ MIN: 1, MAX: 1_000_000_000 });

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
