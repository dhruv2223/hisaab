import { screen } from '@testing-library/react';
import { useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { jsonResponse, mockFetch } from '../test/http.js';
import { renderRoutes, Route } from '../test/renderWithProviders.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';

function LoginStub() {
  const location = useLocation();
  return <p>Login page (from {location.state?.from?.pathname})</p>;
}

function renderProtected() {
  return renderRoutes(
    [
      <Route
        key="secret"
        path="/secret"
        element={
          <ProtectedRoute>
            <p>Secret content</p>
          </ProtectedRoute>
        }
      />,
      <Route key="login" path="/login" element={<LoginStub />} />,
    ],
    { path: '/secret' },
  );
}

describe('ProtectedRoute', () => {
  it('redirects to /login, remembering the page, when /me returns 401', async () => {
    mockFetch({
      'GET /api/auth/me': () =>
        jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }),
    });
    renderProtected();

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    expect(await screen.findByText('Login page (from /secret)')).toBeInTheDocument();
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument();
  });

  it('renders its child when /me returns a user', async () => {
    mockFetch({
      'GET /api/auth/me': () =>
        jsonResponse(200, { data: { user: { id: 'u1', name: 'Asha Rao', email: 'asha@hisaab.test' } } }),
    });
    renderProtected();

    expect(await screen.findByText('Secret content')).toBeInTheDocument();
    expect(screen.queryByText(/Login page/)).not.toBeInTheDocument();
  });
});
