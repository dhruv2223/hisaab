import { describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '../test/http.js';
import { api, ApiError } from './api.js';
import { shouldRetry } from './queryClient.js';

describe('api', () => {
  it('returns the data field on 200 and sends credentials and JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { data: { user: { name: 'Asha' } } }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await api.post('/api/auth/login', { email: 'a@b.co', password: 'x' });

    expect(data).toEqual({ user: { name: 'Asha' } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.co', password: 'x' });
  });

  it('throws ApiError with status, code, message and details on 400', async () => {
    const details = [{ path: 'email', message: 'must be a valid email address' }];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(400, {
          error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details },
        }),
      ),
    );

    const err = await api.post('/api/auth/register', {}).catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details,
    });
  });

  it('throws NETWORK_ERROR with a friendly message when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const err = await api.get('/api/auth/me').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('NETWORK_ERROR');
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/can't reach the server/i);
  });

  it('throws UNEXPECTED_RESPONSE when an error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })));

    const err = await api.get('/api/auth/me').catch((e) => e);

    expect(err).toMatchObject({ status: 502, code: 'UNEXPECTED_RESPONSE' });
  });
});

describe('shouldRetry', () => {
  it('does not retry 4xx errors but retries others up to 3 times', () => {
    expect(shouldRetry(0, new ApiError(401, 'UNAUTHENTICATED', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(0, new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(3, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(false);
  });
});
