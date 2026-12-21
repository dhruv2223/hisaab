import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api.js';

const MAX_RETRIES = 3;

/** A 4xx won't change on retry (bad input, logged out, not found), so don't retry it. */
export function shouldRetry(failureCount, error) {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < MAX_RETRIES;
}

export function createQueryClient({ retry = shouldRetry } = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: { retry },
      mutations: { retry: false },
    },
  });
}

export const queryClient = createQueryClient();
