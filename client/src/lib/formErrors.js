import { ApiError } from './api.js';

const GENERIC_ERROR = 'Something went wrong. Please try again.';

/**
 * Splits a failed request into messages under form fields and one message for
 * the whole form.
 *
 * `fieldFor(path)` maps a server detail path ("amountPaise", "participants.2.percent")
 * to the form field that shows it ("amount", "participants"), or returns
 * undefined. Details the form has no field for, and errors without details
 * (GROUP_NOT_FOUND, NETWORK_ERROR...), become the form message.
 */
export function mapApiError(err, fieldFor) {
  if (!(err instanceof ApiError)) return { fieldErrors: {}, formError: GENERIC_ERROR };

  const fieldErrors = {};
  let unmatched = !err.details?.length;
  for (const { path, message } of err.details ?? []) {
    const field = fieldFor(path);
    if (field) fieldErrors[field] ??= message;
    else unmatched = true;
  }
  return { fieldErrors, formError: unmatched ? err.message || GENERIC_ERROR : null };
}

/** Capitalises a server message ("must be ...") for display on its own. */
export const sentence = (message) => message.charAt(0).toUpperCase() + message.slice(1);
