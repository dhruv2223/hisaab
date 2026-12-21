// The same rules as server/src/validators/auth.validators.js and server/src/constants.js.
// The server stays the final word: anything it rejects still shows under the field.

export const NAME = Object.freeze({ MIN: 2, MAX: 50 });
// MAX is bcrypt's input limit (72 bytes); the byte length is checked as well.
export const PASSWORD = Object.freeze({ MIN: 8, MAX: 72 });

// The server checks emails with zod's z.email() (not the model's looser EMAIL_REGEX);
// this is zod 4's pattern from zod/v4/core/regexes.js (with its needless "\-" escapes
// dropped: a "-" at the end of a character class is already literal).
const EMAIL_REGEX =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
const LETTER = /\p{L}/u;
const DIGIT = /\d/;

const encoder = new TextEncoder();

export function validateName(value = '') {
  const name = value.trim();
  if (!name) return 'Name is required';
  if (name.length < NAME.MIN) return `Name must be at least ${NAME.MIN} characters`;
  if (name.length > NAME.MAX) return `Name must be at most ${NAME.MAX} characters`;
  return undefined;
}

export function validateEmail(value = '') {
  const email = value.trim();
  if (!email) return 'Email is required';
  if (!EMAIL_REGEX.test(email)) return 'Email must be a valid email address';
  return undefined;
}

/** Sign-up password: the strength rules. */
export function validatePassword(value = '') {
  if (!value) return 'Password is required';
  if (value.length < PASSWORD.MIN) return `Password must be at least ${PASSWORD.MIN} characters`;
  if (value.length > PASSWORD.MAX) return `Password must be at most ${PASSWORD.MAX} characters`;
  if (!LETTER.test(value)) return 'Password must contain at least one letter';
  if (!DIGIT.test(value)) return 'Password must contain at least one digit';
  if (encoder.encode(value).length > PASSWORD.MAX) {
    return `Password must be at most ${PASSWORD.MAX} bytes`;
  }
  return undefined;
}

/** Log-in password: only required, as on the server; a weak password is just a wrong one. */
export function validateLoginPassword(value = '') {
  return value ? undefined : 'Password is required';
}

function collect(checks) {
  const errors = {};
  for (const [field, message] of Object.entries(checks)) {
    if (message) errors[field] = message;
  }
  return errors;
}

export function validateLoginForm({ email, password }) {
  return collect({ email: validateEmail(email), password: validateLoginPassword(password) });
}

export function validateRegisterForm({ name, email, password }) {
  return collect({
    name: validateName(name),
    email: validateEmail(email),
    password: validatePassword(password),
  });
}
