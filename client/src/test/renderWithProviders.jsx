import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { createQueryClient } from '../lib/queryClient.js';

/**
 * Renders `<Route>` elements inside a fresh QueryClient (no retries), a
 * MemoryRouter starting at `path`, and the AuthProvider.
 */
export function renderRoutes(routes, { path = '/' } = {}) {
  const queryClient = createQueryClient({ retry: false });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>{routes}</Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

export { Route };
