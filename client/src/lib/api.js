/**
 * The one way the client talks to the API.
 *
 * Success bodies look like { data }, error bodies like { error: { code, message, details? } }
 * (see server/src/middleware/errorHandler.js). On success the `data` field is returned;
 * on failure an ApiError is thrown.
 */

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";
const UNEXPECTED_MESSAGE = 'Something went wrong. Please try again.';

async function readJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function request(method, path, body) {
  const headers = { Accept: 'application/json' };
  const init = { method, headers, credentials: 'include' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }

  const json = await readJson(res);

  if (res.ok) {
    return json?.data;
  }

  const error = json?.error;
  if (error && typeof error.code === 'string') {
    throw new ApiError(
      res.status,
      error.code,
      error.message || UNEXPECTED_MESSAGE,
      Array.isArray(error.details) ? error.details : [],
    );
  }

  // No error body we recognise: e.g. the dev proxy answering while the API is down.
  throw new ApiError(res.status, 'UNEXPECTED_RESPONSE', UNEXPECTED_MESSAGE);
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path, body) => request('DELETE', path, body),
};

export default api;
