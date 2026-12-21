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
// MAX is bcrypt's input limit (72 bytes); the validator also checks the byte length.
export const PASSWORD = Object.freeze({ MIN: 8, MAX: 72 });
export const GROUP_NAME = Object.freeze({ MIN: 2, MAX: 60 });
export const GROUP_DESCRIPTION_MAX = 200;
export const EXPENSE_DESCRIPTION = Object.freeze({ MIN: 1, MAX: 100 });
export const SETTLEMENT_NOTE_MAX = 200;

// A group's member list, the people one expense can be split among, and the
// emails that can be invited when a group is created.
export const GROUP_MEMBERS_MAX = 50;

export const PAGE_SIZE = Object.freeze({ DEFAULT: 20, MAX: 100 });

export const AMOUNT_PAISE = Object.freeze({ MIN: 1, MAX: 1_000_000_000 });

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
