import { z } from 'zod';
import { AMOUNT_PAISE } from '../constants.js';

// Request-shape building blocks shared by the group, expense, settlement and
// dashboard validators.

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'must be a valid id');

export const email = z.string().trim().toLowerCase().pipe(z.email('must be a valid email address'));

export const amountPaise = z
  .number({ error: 'must be a number of paise' })
  .int('must be a whole number of paise')
  .min(AMOUNT_PAISE.MIN, 'must be at least 1 paisa')
  .max(AMOUNT_PAISE.MAX, 'must be at most ₹1,00,00,000');

const DAY_MS = 24 * 60 * 60 * 1000;
const EARLIEST_DATE = new Date('2000-01-01T00:00:00Z');

/**
 * A calendar date sent as YYYY-MM-DD, stored as midday UTC on that date.
 *
 * An expense happens on a day, not at an instant. Midday UTC is the same
 * calendar date everywhere from UTC-11 to UTC+11, so the date a user picked is
 * the date every member sees, and month totals group it into the right month.
 */
export const calendarDate = z.iso
  .date('must be a date in the form YYYY-MM-DD')
  .transform((value) => new Date(`${value}T12:00:00.000Z`))
  .refine((date) => date >= EARLIEST_DATE, 'must be in the year 2000 or later')
  // One day of slack: "today" for a user east of UTC can be tomorrow in UTC.
  .refine((date) => date.getTime() <= Date.now() + DAY_MS, 'cannot be in the future');

function isTimeZone(value) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timeZone = z
  .string()
  .max(64)
  .refine(isTimeZone, 'must be an IANA time zone such as Asia/Kolkata');

/** Route params checked by validate(): the other params (e.g. groupId) are kept. */
export const idParams = (...names) =>
  z.looseObject(Object.fromEntries(names.map((name) => [name, objectId])));
