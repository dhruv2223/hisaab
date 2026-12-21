import { z } from 'zod';
import { timeZone } from './common.js';

export const dashboardQuery = z.strictObject({
  // Months are counted in the user's time zone, so an expense on the evening of
  // the 31st lands in the month the user saw it in.
  tz: timeZone.default('UTC'),
});
