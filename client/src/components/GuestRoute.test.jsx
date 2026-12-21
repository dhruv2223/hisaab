import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { jsonResponse, mockFetch } from '../test/http.js';
import { renderRoutes, Route } from '../test/renderWithProviders.jsx';
import GuestRoute, { redirectTarget } from './GuestRoute.jsx';

describe('redirectTarget', () => {
  const at = (from) => ({ state: from === undefined ? null : { from } });

  it('returns the remembered page, with its search and hash', () => {
    expect(redirectTarget(at({ pathname: '/groups/7', search: '?tab=dues', hash: '#top' }))).toBe(
      '/groups/7?tab=dues#top',
    );
  });

  it('falls back to / when nothing usable was remembered', () => {
    expect(redirectTarget(at(undefined))).toBe('/');
    expect(redirectTarget(at({ pathname: '/login' }))).toBe('/');
    expect(redirectTarget(at({ pathname: '/register' }))).toBe('/');
    expect(redirectTarget(at({ pathname: '//evil.example/x' }))).toBe('/');
    expect(redirectTarget(at({ pathname: 'https://evil.example' }))).toBe('/');
  });
});

describe('GuestRoute', () => {
  it('sends a logged-in user from /login to /', async () => {
    mockFetch({
      'GET /api/auth/me': () =>
        jsonResponse(200, { data: { user: { id: 'u1', name: 'Asha Rao', email: 'asha@hisaab.test' } } }),
    });
    renderRoutes(
      [
        <Route key="guest" element={<GuestRoute />}>
          <Route path="/login" element={<p>Login form</p>} />
        </Route>,
        <Route key="home" path="/" element={<p>Home page</p>} />,
      ],
      { path: '/login' },
    );

    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(screen.queryByText('Login form')).not.toBeInTheDocument();
  });
});
