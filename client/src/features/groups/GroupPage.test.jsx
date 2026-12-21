import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { jsonResponse, mockFetch } from '../../test/http.js';
import ProtectedRoute from '../../components/ProtectedRoute.jsx';
import { renderRoutes, Route } from '../../test/renderWithProviders.jsx';
import GroupPage from './GroupPage.jsx';

const ME = { id: 'a', name: 'Asha Rao', email: 'asha@hisaab.test' };
const BEN = { id: 'b', name: 'Ben Shah', email: 'ben@hisaab.test' };
const GROUP = { id: 'g1', name: 'Flat 402', description: 'Rent and bills', createdBy: 'a', members: [ME, BEN] };

const EXPENSE = {
  id: 'e1',
  description: 'Groceries',
  amountPaise: 1_000,
  category: 'groceries',
  date: '2026-12-01T12:00:00.000Z',
  splitType: 'equal',
  paidBy: { id: 'a', name: 'Asha Rao' },
  splits: [
    { user: { id: 'a', name: 'Asha Rao' }, sharePaise: 500 },
    { user: { id: 'b', name: 'Ben Shah' }, sharePaise: 500 },
  ],
};

function renderGroup(overrides = {}) {
  const fetchMock = mockFetch({
    'GET /api/auth/me': jsonResponse(200, { data: { user: ME } }),
    'GET /api/groups/g1': () => jsonResponse(200, { data: { group: GROUP } }),
    'GET /api/groups/g1/balances': () =>
      jsonResponse(200, {
        data: {
          balances: [
            { user: { id: 'a', name: 'Asha Rao' }, netPaise: 500, isMember: true },
            { user: { id: 'b', name: 'Ben Shah' }, netPaise: -500, isMember: true },
          ],
          payments: [{ from: { id: 'b', name: 'Ben Shah' }, to: { id: 'a', name: 'Asha Rao' }, amountPaise: 500 }],
        },
      }),
    'GET /api/groups/g1/expenses?page=1&limit=10': () =>
      jsonResponse(200, {
        data: { expenses: [EXPENSE], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } },
      }),
    'GET /api/groups/g1/settlements': () => jsonResponse(200, { data: { settlements: [] } }),
    ...overrides,
  });
  renderRoutes(
    [
      <Route key="auth" element={<ProtectedRoute />}>
        <Route path="/groups/:groupId" element={<GroupPage />} />
      </Route>,
    ],
    { path: '/groups/g1' },
  );
  return fetchMock;
}

describe('GroupPage', () => {
  it('shows balances in words and links each suggested payment to a prefilled form', async () => {
    renderGroup();

    const balances = (await screen.findByRole('heading', { name: 'Balances' })).closest('section');
    expect(await within(balances).findByText('you get back')).toBeInTheDocument();
    expect(within(balances).getByText('Ben Shah').nextSibling).toHaveTextContent('owes ₹5.00');

    const record = within(balances).getByRole('link', { name: 'Record Ben Shah paying Asha Rao ₹5.00' });
    expect(record).toHaveAttribute('href', '/groups/g1/settle?from=b&to=a&amount=500');
  });

  it('lists expenses with your share', async () => {
    renderGroup();
    // ("Groceries" is also a category in the filter, so look for the row's title.)
    const row = (await screen.findByText('Groceries', { selector: 'li p' })).closest('li');
    expect(row).toHaveTextContent('₹10.00');
    expect(row).toHaveTextContent('your share ₹5.00');
    expect(within(row).getByRole('link', { name: 'Edit Groceries' })).toHaveAttribute(
      'href',
      '/groups/g1/expenses/e1/edit',
    );
  });

  it('shows why a member cannot be removed', async () => {
    renderGroup({
      'DELETE /api/groups/g1/members/b': () =>
        jsonResponse(409, {
          error: { code: 'MEMBER_HAS_BALANCE', message: 'Settle up first: this person still owes or is owed money' },
        }),
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();

    const members = (await screen.findByText('Members (2)')).closest('section');
    await user.click(within(members).getByRole('button', { name: 'Remove Ben Shah' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Settle up first');
  });

  it('only offers to delete the group to its creator', async () => {
    renderGroup();
    expect(await screen.findByRole('button', { name: 'Delete group' })).toBeInTheDocument();
  });

  it('explains a group the user cannot open', async () => {
    renderGroup({
      'GET /api/groups/g1': () => jsonResponse(404, { error: { code: 'GROUP_NOT_FOUND', message: 'Group not found' } }),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Group not found');
  });
});
