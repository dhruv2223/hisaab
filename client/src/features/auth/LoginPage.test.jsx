import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import GuestRoute from '../../components/GuestRoute.jsx';
import ProtectedRoute from '../../components/ProtectedRoute.jsx';
import { jsonResponse, mockFetch } from '../../test/http.js';
import { renderRoutes, Route } from '../../test/renderWithProviders.jsx';
import LoginPage from './LoginPage.jsx';

const USER = { id: 'u1', name: 'Asha Rao', email: 'asha@hisaab.test' };
const unauthenticated = () =>
  jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });

function renderLogin() {
  return renderRoutes(
    [
      <Route key="guest" element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>,
      <Route key="home" path="/" element={<p>Home page</p>} />,
    ],
    { path: '/login' },
  );
}

const loginCalls = (fetchMock) =>
  fetchMock.mock.calls.filter(([url, init]) => url === '/api/auth/login' && init?.method === 'POST');

describe('LoginPage', () => {
  it('shows field errors on an empty submit and does not call the API', async () => {
    const fetchMock = mockFetch({ 'GET /api/auth/me': unauthenticated });
    const user = userEvent.setup();
    renderLogin();

    await user.click(await screen.findByRole('button', { name: 'Log in' }));

    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Email is required');
    expect(email).toHaveFocus();
    expect(loginCalls(fetchMock)).toHaveLength(0);
  });

  it("shows the server's INVALID_CREDENTIALS message in an alert", async () => {
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () =>
        jsonResponse(401, {
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
        }),
    });
    const user = userEvent.setup();
    renderLogin();

    await user.type(await screen.findByLabelText('Email'), 'asha@hisaab.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  it('navigates to / after a successful log-in', async () => {
    const fetchMock = mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () => jsonResponse(200, { data: { user: USER } }),
    });
    const user = userEvent.setup();
    renderLogin();

    await user.type(await screen.findByLabelText('Email'), 'asha@hisaab.test');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Home page')).toBeInTheDocument();
    const [[, init]] = loginCalls(fetchMock);
    expect(JSON.parse(init.body)).toEqual({ email: 'asha@hisaab.test', password: 'Password123' });
  });

  it('disables the button and shows progress while the request runs', async () => {
    let respond;
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () => new Promise((resolve) => (respond = resolve)),
    });
    const user = userEvent.setup();
    renderLogin();

    await user.type(await screen.findByLabelText('Email'), 'asha@hisaab.test');
    await user.type(screen.getByLabelText('Password'), 'Password123{Enter}');

    const busy = await screen.findByRole('button', { name: 'Signing in…' });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');

    respond(jsonResponse(200, { data: { user: USER } }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });

  it('returns to the page the user wanted after logging in', async () => {
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/login': () => jsonResponse(200, { data: { user: USER } }),
    });
    const user = userEvent.setup();
    renderRoutes(
      [
        <Route key="guest" element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>,
        <Route
          key="wanted"
          path="/groups/7"
          element={
            <ProtectedRoute>
              <p>Group 7</p>
            </ProtectedRoute>
          }
        />,
      ],
      { path: '/groups/7' },
    );

    await user.type(await screen.findByLabelText('Email'), 'asha@hisaab.test');
    await user.type(screen.getByLabelText('Password'), 'Password123{Enter}');

    expect(await screen.findByText('Group 7')).toBeInTheDocument();
  });
});
