import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { useTestDB } from './helpers/db.js';

useTestDB();

const validUser = (overrides = {}) => ({
  name: 'Asha Rao',
  email: 'asha@example.com',
  password: 'secret123',
  ...overrides,
});

const register = (body = validUser()) => request(app).post('/api/auth/register').send(body);
const login = (body) => request(app).post('/api/auth/login').send(body);

// The "token" Set-Cookie header as { value, attributes }, attribute names lowercased
// and flag attributes (HttpOnly, Secure) set to true. undefined if not set.
function getTokenCookie(res) {
  const header = [res.headers['set-cookie'] ?? []]
    .flat()
    .find((cookie) => cookie.startsWith('token='));
  if (!header) return undefined;

  const [pair, ...parts] = header.split(';').map((part) => part.trim());
  const attributes = Object.fromEntries(
    parts.map((part) => {
      const [key, ...rest] = part.split('=');
      return [key.toLowerCase(), rest.length ? rest.join('=') : true];
    }),
  );
  return { value: pair.slice('token='.length), attributes };
}

function expectAuthCookie(res) {
  const cookie = getTokenCookie(res);
  expect(cookie).toBeDefined();
  expect(cookie.value).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
  expect(cookie.attributes.httponly).toBe(true);
  expect(cookie.attributes.samesite).toBe('Lax');
  expect(cookie.attributes.path).toBe('/');
  expect(cookie.attributes['max-age']).toBe('604800');
  expect(cookie.attributes).not.toHaveProperty('secure');
  return cookie;
}

function expectPublicUser(user) {
  expect(user.id).toMatch(/^[a-f0-9]{24}$/);
  expect(typeof user.name).toBe('string');
  expect(typeof user.email).toBe('string');
  expect(Number.isNaN(Date.parse(user.createdAt))).toBe(false);
  expect(Number.isNaN(Date.parse(user.updatedAt))).toBe(false);
  expect(user).not.toHaveProperty('_id');
  expect(user).not.toHaveProperty('__v');
  expect(user).not.toHaveProperty('passwordHash');
}

// Flips one character in the middle of the signature part of a JWT.
function tamper(token) {
  const [header, payload, signature] = token.split('.');
  const i = Math.floor(signature.length / 2);
  const flipped = signature[i] === 'A' ? 'B' : 'A';
  return [header, payload, signature.slice(0, i) + flipped + signature.slice(i + 1)].join('.');
}

function expectError(res, status, code) {
  expect(res.status).toBe(status);
  expect(res.body.error.code).toBe(code);
  expect(typeof res.body.error.message).toBe('string');
  expect(res.body.data).toBeUndefined();
}

describe('POST /api/auth/register', () => {
  it('returns 201 with the user and sets the auth cookie', async () => {
    const res = await register();

    expect(res.status).toBe(201);
    const { user } = res.body.data;
    expectPublicUser(user);
    expect(user.name).toBe('Asha Rao');
    expect(user.email).toBe('asha@example.com');

    const cookie = expectAuthCookie(res);
    expect(res.body.data).not.toHaveProperty('token');
    expect(JSON.stringify(res.body)).not.toContain(cookie.value);
  });

  it('trims the name and stores the email trimmed and lowercased', async () => {
    const res = await register(validUser({ name: '  Asha Rao  ', email: '  Asha@Example.COM ' }));

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('asha@example.com');
    expect(res.body.data.user.name).toBe('Asha Rao');

    const stored = await User.findOne({ email: 'asha@example.com' }).select('+passwordHash');
    expect(stored).not.toBeNull();
    expect(stored.id).toBe(res.body.data.user.id);
    expect(stored.name).toBe('Asha Rao');
    expect(stored.passwordHash).not.toBe('secret123');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it.each(['asha@example.com', 'ASHA@Example.com', '  asha@example.com  '])(
    'returns 409 EMAIL_TAKEN for %j when the email is already registered',
    async (email) => {
      await register();

      const res = await register(validUser({ name: 'Someone Else', email }));

      expectError(res, 409, 'EMAIL_TAKEN');
      expect(getTokenCookie(res)).toBeUndefined();
      expect(await User.countDocuments()).toBe(1);
    },
  );

  it.each([
    ['a 1-character name', { name: 'A' }, 'name'],
    ['a name that is 1 character after trimming', { name: '  A  ' }, 'name'],
    ['a 51-character name', { name: 'a'.repeat(51) }, 'name'],
    ['a missing name', { name: undefined }, 'name'],
    ['an invalid email', { email: 'not-an-email' }, 'email'],
    ['a missing email', { email: undefined }, 'email'],
    ['a 7-character password', { password: 'abcd123' }, 'password'],
    ['a 73-character password', { password: 'a1'.repeat(36) + 'a' }, 'password'],
    ['a password without a letter', { password: '12345678' }, 'password'],
    ['a password without a digit', { password: 'abcdefgh' }, 'password'],
    // 41 characters but 81 UTF-8 bytes: only the byte limit can catch it.
    ['a password over 72 bytes', { password: '\u00e9'.repeat(40) + '1' }, 'password'],
  ])('returns 400 VALIDATION_ERROR for %s', async (_label, overrides, field) => {
    const res = await register(validUser(overrides));

    expectError(res, 400, 'VALIDATION_ERROR');
    const paths = res.body.error.details.map((detail) => detail.path);
    expect([...new Set(paths)]).toEqual([field]);
    for (const detail of res.body.error.details) {
      expect(typeof detail.message).toBe('string');
    }
    expect(getTokenCookie(res)).toBeUndefined();
    expect(await User.countDocuments()).toBe(0);
  });

  it('returns 400 with a "body" detail for an unknown field', async () => {
    const res = await register(validUser({ isAdmin: true }));

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual({ path: 'body', message: expect.any(String) });
    expect(await User.countDocuments()).toBe(0);
  });

  it.each([
    ['a 2-character name', { name: 'Al' }],
    ['a 50-character name', { name: 'a'.repeat(50) }],
    ['an 8-character password', { password: 'abcdefg1' }],
    ['a 72-character password', { password: 'a1'.repeat(36) }],
    ['a multi-byte password of exactly 72 bytes', { password: '\u00e9'.repeat(35) + 'a1' }],
  ])('accepts %s', async (_label, overrides) => {
    const res = await register(validUser(overrides));

    expect(res.status).toBe(201);
  });
});

describe('POST /api/auth/login', () => {
  let registered;

  beforeEach(async () => {
    registered = (await register()).body.data.user;
  });

  it('returns 200 with the user and sets the auth cookie', async () => {
    const res = await login({ email: 'asha@example.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expectPublicUser(res.body.data.user);
    expect(res.body.data.user.id).toBe(registered.id);
    const cookie = expectAuthCookie(res);
    expect(JSON.stringify(res.body)).not.toContain(cookie.value);
  });

  it('accepts the email in a different case and with surrounding spaces', async () => {
    const res = await login({ email: '  ASHA@Example.COM ', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(registered.id);
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
    const res = await login({ email: 'asha@example.com', password: 'wrong-pass1' });

    expectError(res, 401, 'INVALID_CREDENTIALS');
    expect(getTokenCookie(res)).toBeUndefined();
  });

  it('returns the same 401 body for an unknown email as for a wrong password', async () => {
    const wrongPassword = await login({ email: 'asha@example.com', password: 'wrong-pass1' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'wrong-pass1' });

    expectError(unknownEmail, 401, 'INVALID_CREDENTIALS');
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(getTokenCookie(unknownEmail)).toBeUndefined();
  });

  it('does not apply the sign-up password rules: a weak password is just wrong', async () => {
    const res = await login({ email: 'asha@example.com', password: 'x' });

    expectError(res, 401, 'INVALID_CREDENTIALS');
  });

  it('returns 400 VALIDATION_ERROR for an empty password', async () => {
    const res = await login({ email: 'asha@example.com', password: '' });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details.map((detail) => detail.path)).toContain('password');
  });

  it('returns 400 with a "body" detail for an unknown field', async () => {
    const res = await login({ email: 'asha@example.com', password: 'secret123', remember: true });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual({ path: 'body', message: expect.any(String) });
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 UNAUTHENTICATED without a cookie', async () => {
    const res = await request(app).get('/api/auth/me');

    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('returns 401 UNAUTHENTICATED for a token with a tampered signature', async () => {
    const { value } = getTokenCookie(await register());

    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${tamper(value)}`);

    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('returns 401 UNAUTHENTICATED for an expired token', async () => {
    const { user } = (await register()).body.data;
    const expired = jwt.sign(
      { sub: user.id, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET,
      { algorithm: 'HS256' },
    );

    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${expired}`);

    expectError(res, 401, 'UNAUTHENTICATED');
  });

  it('returns 200 with the logged-in user for a valid cookie', async () => {
    const agent = request.agent(app);
    const { user } = (await agent.post('/api/auth/register').send(validUser())).body.data;

    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(200);
    expectPublicUser(res.body.data.user);
    expect(res.body.data.user.id).toBe(user.id);
    expect(res.body.data.user.email).toBe('asha@example.com');
  });

  it('returns 401 UNAUTHENTICATED when the user no longer exists', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser());
    await User.deleteMany({});

    const res = await agent.get('/api/auth/me');

    expectError(res, 401, 'UNAUTHENTICATED');
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the auth cookie so /me is rejected afterwards', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser());
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const res = await agent.post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { ok: true } });
    const cookie = getTokenCookie(res);
    expect(cookie).toBeDefined();
    expect(cookie.value).toBe('');
    expect(cookie.attributes.expires).toMatch(/1970/);
    expect(cookie.attributes.path).toBe('/');

    expectError(await agent.get('/api/auth/me'), 401, 'UNAUTHENTICATED');
  });

  it('returns 200 when not logged in', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { ok: true } });
  });
});
