import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import env from '../config/env.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';

const BCRYPT_COST = env.NODE_ENV === 'test' ? 4 : 10;

const emailTaken = () => ApiError.conflict('Email is already in use', { code: 'EMAIL_TAKEN' });

// One error for both an unknown email and a wrong password, so the response
// does not reveal which emails have accounts.
const invalidCredentials = () =>
  ApiError.unauthorized('Invalid email or password', { code: 'INVALID_CREDENTIALS' });

// Compared against when the email is unknown, so that path takes as long as a
// wrong password. Hashed once, lazily, at the same cost as real hashes.
let dummyHash;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('not-a-real-password-0', BCRYPT_COST));

export async function register({ name, email, password }) {
  if (await User.exists({ email })) {
    throw emailTaken();
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  try {
    const user = await User.create({ name, email, passwordHash });
    return user.toJSON();
  } catch (err) {
    // Two sign-ups with the same email racing past the check above.
    if (err?.code === 11000) throw emailTaken();
    throw err;
  }
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    await bcrypt.compare(password, await getDummyHash());
    throw invalidCredentials();
  }

  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw invalidCredentials();
  }
  return user.toJSON();
}

/** Returns the user as JSON, or null if the id is malformed or no such user exists. */
export async function getUserById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const user = await User.findById(id);
  return user ? user.toJSON() : null;
}
