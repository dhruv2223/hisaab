import { z } from 'zod';
import {
  DEFAULT_EXPENSE_CATEGORY,
  EXPENSE_CATEGORIES,
  EXPENSE_DESCRIPTION,
  GROUP_MEMBERS_MAX,
  PAGE_SIZE,
} from '../constants.js';
import { amountPaise, calendarDate, objectId } from './common.js';

const participants = (entry) =>
  z
    .array(entry)
    .min(1, 'must include at least one person')
    .max(GROUP_MEMBERS_MAX, `can include at most ${GROUP_MEMBERS_MAX} people`);

const base = {
  description: z
    .string()
    .trim()
    .min(EXPENSE_DESCRIPTION.MIN, 'is required')
    .max(EXPENSE_DESCRIPTION.MAX, `must be at most ${EXPENSE_DESCRIPTION.MAX} characters`),
  amountPaise,
  paidBy: objectId,
  category: z.enum(EXPENSE_CATEGORIES).default(DEFAULT_EXPENSE_CATEGORY),
  date: calendarDate,
};

/**
 * The body for creating or replacing an expense. The participant fields depend
 * on splitType, so the shape is checked here, and the arithmetic (shares adding
 * up, percents adding up to 100) is checked by computeSplits.
 */
export const expenseSchema = z.discriminatedUnion(
  'splitType',
  [
    z.strictObject({
      ...base,
      splitType: z.literal('equal'),
      participants: participants(z.strictObject({ user: objectId })),
    }),
    z.strictObject({
      ...base,
      splitType: z.literal('exact'),
      participants: participants(
        z.strictObject({
          user: objectId,
          sharePaise: z.number().int('must be a whole number of paise').min(0, 'cannot be negative'),
        }),
      ),
    }),
    z.strictObject({
      ...base,
      splitType: z.literal('percentage'),
      participants: participants(
        z.strictObject({
          user: objectId,
          percent: z.number().min(0, 'cannot be negative').max(100, 'cannot be more than 100'),
        }),
      ),
    }),
  ],
  { error: 'splitType must be one of equal, exact, percentage' },
);

export const listExpensesQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE.MAX).default(PAGE_SIZE.DEFAULT),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
});
