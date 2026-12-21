import { z } from 'zod';
import { SETTLEMENT_NOTE_MAX } from '../constants.js';
import { amountPaise, calendarDate, objectId } from './common.js';

export const settlementSchema = z
  .strictObject({
    from: objectId,
    to: objectId,
    amountPaise,
    note: z
      .string()
      .trim()
      .max(SETTLEMENT_NOTE_MAX, `must be at most ${SETTLEMENT_NOTE_MAX} characters`)
      .default(''),
    date: calendarDate.optional(),
  })
  .refine((body) => body.from !== body.to, {
    path: ['to'],
    message: 'must be a different person from the payer',
  });
