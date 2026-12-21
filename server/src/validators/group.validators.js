import { z } from 'zod';
import { GROUP_DESCRIPTION_MAX, GROUP_MEMBERS_MAX, GROUP_NAME } from '../constants.js';
import { email } from './common.js';

const name = z
  .string()
  .trim()
  .min(GROUP_NAME.MIN, `must be at least ${GROUP_NAME.MIN} characters`)
  .max(GROUP_NAME.MAX, `must be at most ${GROUP_NAME.MAX} characters`);

const description = z
  .string()
  .trim()
  .max(GROUP_DESCRIPTION_MAX, `must be at most ${GROUP_DESCRIPTION_MAX} characters`);

export const createGroupSchema = z.strictObject({
  name,
  description: description.default(''),
  // The creator is always a member, so up to GROUP_MEMBERS_MAX - 1 others.
  memberEmails: z
    .array(email)
    .max(GROUP_MEMBERS_MAX - 1, `can list at most ${GROUP_MEMBERS_MAX - 1} people`)
    .default([]),
});

export const updateGroupSchema = z
  .strictObject({ name: name.optional(), description: description.optional() })
  .refine((body) => body.name !== undefined || body.description !== undefined, {
    message: 'send a name or a description to change',
  });

export const addMemberSchema = z.strictObject({ email });
