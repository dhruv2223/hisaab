import { describe, expect, it } from 'vitest';
import {
  validateEmail,
  validateLoginForm,
  validateLoginPassword,
  validateName,
  validatePassword,
  validateRegisterForm,
} from './validation.js';

// Mirrors server/src/validators/auth.validators.js.

describe('validateName', () => {
  it('requires 2 to 50 characters after trimming', () => {
    expect(validateName('')).toBe('Name is required');
    expect(validateName('   ')).toBe('Name is required');
    expect(validateName(' A ')).toBe('Name must be at least 2 characters');
    expect(validateName('Al')).toBeUndefined();
    expect(validateName(`  ${'a'.repeat(50)}  `)).toBeUndefined();
    expect(validateName('a'.repeat(51))).toBe('Name must be at most 50 characters');
  });
});

describe('validateEmail', () => {
  it('accepts what the server accepts, after trimming', () => {
    for (const email of ['asha@hisaab.test', ' Asha.Rao+bills@Example.COM ', "o'neil@mail.co.in"]) {
      expect(validateEmail(email), email).toBeUndefined();
    }
  });

  it("rejects what zod's z.email() rejects", () => {
    expect(validateEmail('')).toBe('Email is required');
    for (const email of [
      'asha',
      'asha@hisaab',
      'asha@hisaab.c',
      'a..b@x.com',
      '.a@x.com',
      'ü@x.in',
      'a!b@x.com',
      'x@sub_domain.com',
      'a b@x.com',
    ]) {
      expect(validateEmail(email), email).toBe('Email must be a valid email address');
    }
  });
});

describe('validatePassword (sign-up)', () => {
  it('requires 8 to 72 characters with a letter and a digit', () => {
    expect(validatePassword('')).toBe('Password is required');
    expect(validatePassword('abc1234')).toBe('Password must be at least 8 characters');
    expect(validatePassword('abcd1234')).toBeUndefined();
    expect(validatePassword(`a1${'x'.repeat(70)}`)).toBeUndefined();
    expect(validatePassword(`a1${'x'.repeat(71)}`)).toBe('Password must be at most 72 characters');
    expect(validatePassword('12345678')).toBe('Password must contain at least one letter');
    expect(validatePassword('abcdefgh')).toBe('Password must contain at least one digit');
  });

  it('counts any Unicode letter as a letter', () => {
    expect(validatePassword('пароль12')).toBeUndefined();
  });

  it('rejects passwords over 72 UTF-8 bytes, as bcrypt would truncate them', () => {
    // "é" is 2 bytes: 35 of them plus a digit is 71 bytes (fine), 36 plus a digit is 73.
    expect(validatePassword(`${'é'.repeat(35)}1`)).toBeUndefined();
    expect(validatePassword(`${'é'.repeat(36)}1`)).toBe('Password must be at most 72 bytes');
  });
});

describe('log-in rules', () => {
  it('only requires the password to be non-empty', () => {
    expect(validateLoginPassword('')).toBe('Password is required');
    expect(validateLoginPassword('x')).toBeUndefined();
  });

  it('returns only the failing fields', () => {
    expect(validateLoginForm({ email: 'asha@hisaab.test', password: '' })).toEqual({
      password: 'Password is required',
    });
    expect(
      validateRegisterForm({ name: 'Asha', email: 'asha@hisaab.test', password: 'Password123' }),
    ).toEqual({});
  });
});
