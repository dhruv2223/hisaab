import { vi } from 'vitest';

/** A fetch Response with a JSON body. */
export function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Stubs global fetch with a router: `routes` maps "METHOD /path" to a function
 * (or value) giving the Response. Unknown routes fail the test loudly.
 */
export function mockFetch(routes) {
  const fetchMock = vi.fn(async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${url}`;
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    return typeof handler === 'function' ? handler(init) : handler;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
