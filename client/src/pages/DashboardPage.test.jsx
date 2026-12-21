import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { niceScale } from '../features/dashboard/SpendingChart.jsx';
import { jsonResponse, mockFetch } from '../test/http.js';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import { renderRoutes, Route } from '../test/renderWithProviders.jsx';
import DashboardPage from './DashboardPage.jsx';

const ME = { id: 'a', name: 'Asha Rao', email: 'asha@hisaab.test' };
const DASHBOARD_URL = `/api/dashboard?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`;

const empty = { food: 0, groceries: 0, rent: 0, utilities: 0, travel: 0, entertainment: 0, other: 0 };
const month = (m, food = 0, rent = 0) => ({
  month: m,
  totalPaise: food + rent,
  byCategory: { ...empty, food, rent },
});

function renderDashboard(data) {
  mockFetch({
    'GET /api/auth/me': jsonResponse(200, { data: { user: ME } }),
    [`GET ${DASHBOARD_URL}`]: () => jsonResponse(200, { data }),
  });
  renderRoutes([
    <Route key="auth" element={<ProtectedRoute />}>
      <Route path="/" element={<DashboardPage />} />
    </Route>,
  ]);
}

describe('DashboardPage', () => {
  it('shows totals, each group in words, and spending', async () => {
    renderDashboard({
      totals: { youOwePaise: 30_000, youAreOwedPaise: 50_000, netPaise: 20_000 },
      groups: [
        { id: 'g1', name: 'Flat 402', memberCount: 4, myNetPaise: 50_000 },
        { id: 'g2', name: 'Goa Trip', memberCount: 3, myNetPaise: -30_000 },
        { id: 'g3', name: 'Book club', memberCount: 1, myNetPaise: 0 },
      ],
      spending: [
        month('2026-07'),
        month('2026-08'),
        month('2026-09'),
        month('2026-10', 1_000, 50_000),
        month('2026-11'),
        month('2026-12', 2_500),
      ],
      recentExpenses: [],
    });

    expect(await screen.findByText('Hi, Asha')).toBeInTheDocument();
    expect((await screen.findByText('Overall, you get back')).nextSibling).toHaveTextContent('₹200.00');

    const groups = screen.getByRole('heading', { name: 'Your groups' }).closest('section');
    expect(within(groups).getByRole('link', { name: /Flat 402.*you get back ₹500\.00/ })).toHaveAttribute(
      'href',
      '/groups/g1',
    );
    expect(within(groups).getByRole('link', { name: /Goa Trip.*you owe ₹300\.00/ })).toBeInTheDocument();
    expect(within(groups).getByRole('link', { name: /Book club.*settled up/ })).toBeInTheDocument();

    // The chart is described for screen readers, and the table view carries every value.
    expect(screen.getByRole('img', { name: /October 2026: ₹510\.00/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /December 2026 ₹25\.00 Food ₹25\.00/ })).toBeInTheDocument();
    // Six months of food: ₹35.00 of ₹535.00 total, rent the rest.
    expect(screen.getByText('Rent').closest('li')).toHaveTextContent('₹500.00 93%');
  });

  it('invites a new user to create a group', async () => {
    renderDashboard({
      totals: { youOwePaise: 0, youAreOwedPaise: 0, netPaise: 0 },
      groups: [],
      spending: [],
      recentExpenses: [],
    });

    expect(await screen.findByRole('heading', { name: 'Start your first group' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create a group' })).toHaveAttribute('href', '/groups/new');
  });
});

describe('niceScale', () => {
  it('rounds the axis up to a friendly number', () => {
    expect(niceScale(1_927_000)).toEqual({ top: 2_000_000, step: 500_000 });
    expect(niceScale(51_000)).toEqual({ top: 80_000, step: 20_000 });
    expect(niceScale(0)).toEqual({ top: 40_000, step: 10_000 });
  });
});
