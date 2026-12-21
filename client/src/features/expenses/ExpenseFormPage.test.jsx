import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, mockFetch } from '../../test/http.js';
import ProtectedRoute from '../../components/ProtectedRoute.jsx';
import { renderRoutes, Route } from '../../test/renderWithProviders.jsx';
import ExpenseFormPage from './ExpenseFormPage.jsx';

const ME = { id: 'a', name: 'Asha Rao', email: 'asha@hisaab.test' };
const GROUP = {
  id: 'g1',
  name: 'Flat 402',
  description: '',
  createdBy: 'a',
  members: [ME, { id: 'b', name: 'Ben', email: 'ben@hisaab.test' }, { id: 'c', name: 'Chen', email: 'chen@hisaab.test' }],
};

function renderForm(routes) {
  const fetchMock = mockFetch({
    'GET /api/auth/me': jsonResponse(200, { data: { user: ME } }),
    'GET /api/groups/g1': () => jsonResponse(200, { data: { group: GROUP } }),
    ...routes,
  });
  renderRoutes(
    [
      <Route key="auth" element={<ProtectedRoute />}>
        <Route path="/groups/:groupId/expenses/new" element={<ExpenseFormPage />} />
        <Route path="/groups/:groupId" element={<p>Group page</p>} />
      </Route>,
    ],
    { path: '/groups/g1/expenses/new' },
  );
  return fetchMock;
}

const postedBodies = (fetchMock) =>
  fetchMock.mock.calls
    .filter(([url, init]) => url === '/api/groups/g1/expenses' && init?.method === 'POST')
    .map(([, init]) => JSON.parse(init.body));

describe('ExpenseFormPage', () => {
  it('adds a percentage expense and returns to the group', async () => {
    const fetchMock = renderForm({
      'POST /api/groups/g1/expenses': () => jsonResponse(201, { data: { expense: { id: 'e1' } } }),
    });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('What was it for?'), 'Pizza');
    await user.type(screen.getByLabelText('Amount (₹)'), '1,860');
    await user.selectOptions(screen.getByLabelText('Category'), 'food');
    await user.click(screen.getByRole('radio', { name: 'Percentages' }));
    await user.type(screen.getByLabelText('Asha Rao (you)'), '40');
    await user.type(screen.getByLabelText('Ben'), '30');
    await user.type(screen.getByLabelText('Chen'), '30');
    expect(screen.getByText('100% of 100% assigned')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    expect(await screen.findByText('Group page')).toBeInTheDocument();
    expect(postedBodies(fetchMock)).toEqual([
      expect.objectContaining({
        description: 'Pizza',
        amountPaise: 186_000,
        paidBy: 'a',
        category: 'food',
        splitType: 'percentage',
        participants: [
          { user: 'a', percent: 40 },
          { user: 'b', percent: 30 },
          { user: 'c', percent: 30 },
        ],
      }),
    ]);
  });

  it('catches an exact split that does not add up without calling the API', async () => {
    const fetchMock = renderForm({});
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('What was it for?'), 'Groceries');
    await user.type(screen.getByLabelText('Amount (₹)'), '500');
    await user.click(screen.getByRole('radio', { name: 'Exact amounts' }));
    await user.type(screen.getByLabelText('Ben'), '200');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    const group = screen.getByRole('group', { name: 'Split between' });
    expect(group).toHaveAccessibleDescription(/₹300\.00 still to assign/);
    expect(screen.getByRole('heading', { name: 'Split between' })).toHaveFocus();
    expect(postedBodies(fetchMock)).toHaveLength(0);
  });

  it("shows the server's field errors under the right fields", async () => {
    renderForm({
      'POST /api/groups/g1/expenses': () =>
        jsonResponse(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request validation failed',
            details: [{ path: 'date', message: 'cannot be in the future' }],
          },
        }),
    });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('What was it for?'), 'Taxi');
    await user.type(screen.getByLabelText('Amount (₹)'), '300');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    expect(await screen.findByLabelText('Date')).toHaveAccessibleDescription('Cannot be in the future');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a split error from the server beside the people', async () => {
    renderForm({
      'POST /api/groups/g1/expenses': () =>
        jsonResponse(400, {
          error: { code: 'PARTICIPANT_NOT_MEMBER', message: 'Everyone in the split must be in this group' },
        }),
    });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('What was it for?'), 'Taxi');
    await user.type(screen.getByLabelText('Amount (₹)'), '300');
    await user.click(screen.getByRole('button', { name: 'Add expense' }));

    const group = await screen.findByRole('group', { name: 'Split between' });
    expect(await within(group).findByText('Everyone in the split must be in this group')).toBeInTheDocument();
  });

  it('previews an equal split as people are unticked', async () => {
    renderForm({});
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Amount (₹)'), '100');
    expect(screen.getByText(/₹33\.33–₹33\.34 each for 3/)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Chen'));
    expect(screen.getByText('₹50.00 each for 2')).toBeInTheDocument();
  });
});
