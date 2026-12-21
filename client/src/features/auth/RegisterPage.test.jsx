import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import GuestRoute from '../../components/GuestRoute.jsx';
import { jsonResponse, mockFetch } from '../../test/http.js';
import { renderRoutes, Route } from '../../test/renderWithProviders.jsx';
import RegisterPage from './RegisterPage.jsx';

const unauthenticated = () =>
  jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });

function renderRegister() {
  return renderRoutes(
    [
      <Route key="guest" element={<GuestRoute />}>
        <Route path="/register" element={<RegisterPage />} />
      </Route>,
      <Route key="home" path="/" element={<p>Home page</p>} />,
    ],
    { path: '/register' },
  );
}

async function fillValidForm(user) {
  await user.type(await screen.findByLabelText('Name'), 'Asha Rao');
  await user.type(screen.getByLabelText('Email'), 'asha@hisaab.test');
  await user.type(screen.getByLabelText('Password'), 'Password123');
}

describe('RegisterPage', () => {
  it("shows the server's VALIDATION_ERROR details under the matching field and focuses it", async () => {
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/register': () =>
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ path: 'email', message: 'must be a valid email address' }],
          },
        }),
    });
    const user = userEvent.setup();
    renderRegister();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    const email = screen.getByLabelText('Email');
    expect(await screen.findByText('Email must be a valid email address')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveFocus();
    // Every detail matched a field, so there is no form-level alert.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows EMAIL_TAKEN in an alert above the form and keeps focus in the form', async () => {
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/register': () =>
        jsonResponse(409, { error: { code: 'EMAIL_TAKEN', message: 'Email is already in use' } }),
    });
    const user = userEvent.setup();
    renderRegister();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already in use');
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });

  it('lands on / after signing up', async () => {
    mockFetch({
      'GET /api/auth/me': unauthenticated,
      'POST /api/auth/register': () =>
        jsonResponse(201, { data: { user: { id: 'u1', name: 'Asha Rao', email: 'asha@hisaab.test' } } }),
    });
    const user = userEvent.setup();
    renderRegister();

    await fillValidForm(user);
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });
});
