import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { PASSWORD, USER_NAME } from '../constants.js';

// Trim and lowercase before the format check, so " Asha@Example.COM " is accepted.
const email = z.string().trim().toLowerCase().pipe(z.email('must be a valid email address'));

const name = z
  .string()
  .trim()
  .min(USER_NAME.MIN, `must be at least ${USER_NAME.MIN} characters`)
  .max(USER_NAME.MAX, `must be at most ${USER_NAME.MAX} characters`);

const newPassword = z
  .string()
  .min(PASSWORD.MIN, `must be at least ${PASSWORD.MIN} characters`)
  .max(PASSWORD.MAX, `must be at most ${PASSWORD.MAX} characters`)
  .regex(/\p{L}/u, 'must contain at least one letter')
  .regex(/\d/, 'must contain at least one digit')
  // bcrypt only reads the first 72 bytes; multi-byte characters can pass the
  // character limit and still be silently truncated.
  .refine((value) => !bcrypt.truncates(value), `must be at most ${PASSWORD.MAX} bytes`);

export const registerSchema = z.strictObject({
  name,
  email,
  password: newPassword,
});

// Strength rules apply at sign-up only: a malformed password here is just a wrong one.
export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'is required'),
});
