import { Link } from 'react-router';
import Balance from '../components/Balance.jsx';
import QueryState from '../components/QueryState.jsx';
import Card from '../components/ui/Card.jsx';
import LinkButton from '../components/ui/LinkButton.jsx';
import { useAuth } from '../features/auth/AuthContext.jsx';
import SpendingChart, { CategoryBreakdown } from '../features/dashboard/SpendingChart.jsx';
import { useDashboard } from '../features/groups/queries.js';
import { categoryLabel } from '../lib/categories.js';
import { formatDate } from '../lib/dates.js';
import { formatPaise } from '../lib/money.js';

function StatTile({ label, paise, tone }) {
  const tones = { good: 'text-emerald-700', bad: 'text-red-700', neutral: 'text-slate-900' };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tones[tone]}`}>{formatPaise(paise)}</p>
    </div>
  );
}

function NoGroups() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
      <h2 className="text-lg font-semibold">Start your first group</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
        A group is a flat, a trip or anyone you share costs with. Add the people, log what each of you
        pays, and Hisaab works out who owes whom.
      </p>
      <LinkButton to="/groups/new" className="mt-4">
        Create a group
      </LinkButton>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const dashboard = useDashboard();
  const firstName = user.name.split(' ')[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hi, {firstName}</h1>
          <p className="text-sm text-slate-600">Here's where you stand across all your groups.</p>
        </div>
        <LinkButton to="/groups/new">New group</LinkButton>
      </div>

      <QueryState query={dashboard} loading="Loading your balances…" errorTitle="Couldn't load your dashboard">
        {({ totals, groups, spending, recentExpenses }) =>
          groups.length === 0 ? (
            <NoGroups />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatTile label="You are owed" paise={totals.youAreOwedPaise} tone="good" />
                <StatTile label="You owe" paise={totals.youOwePaise} tone="bad" />
                <StatTile
                  label={
                    totals.netPaise > 0
                      ? 'Overall, you get back'
                      : totals.netPaise < 0
                        ? 'Overall, you owe'
                        : 'Overall, settled up'
                  }
                  paise={Math.abs(totals.netPaise)}
                  tone={totals.netPaise > 0 ? 'good' : totals.netPaise < 0 ? 'bad' : 'neutral'}
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-5">
                <Card title="Your groups" className="lg:col-span-2">
                  <ul className="-my-2 divide-y divide-slate-100">
                    {groups.map((group) => (
                      <li key={group.id}>
                        <Link
                          to={`/groups/${group.id}`}
                          className="flex items-center justify-between gap-3 py-2 hover:text-emerald-800"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{group.name}</span>
                            <span className="text-xs text-slate-500">
                              {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'}
                            </span>
                          </span>
                          <Balance netPaise={group.myNetPaise} you className="shrink-0 text-right text-sm" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>

                <Card title="Your spending, last 6 months" className="lg:col-span-3">
                  <p className="-mt-1 mb-3 text-xs text-slate-500">
                    Your own share of each expense, not what you paid at the till.
                  </p>
                  <SpendingChart spending={spending} />
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-5">
                <Card title="Recent expenses" className="lg:col-span-3">
                  {recentExpenses.length === 0 ? (
                    <p className="text-sm text-slate-500">No expenses yet.</p>
                  ) : (
                    <ul className="-my-2 divide-y divide-slate-100">
                      {recentExpenses.map((e) => (
                        <li
                          key={e.id}
                          className="flex flex-col gap-0.5 py-2 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{e.description}</p>
                            <p className="text-xs text-slate-500">
                              {formatDate(e.date)} · {categoryLabel(e.category)} ·{' '}
                              <Link to={`/groups/${e.group.id}`} className="underline underline-offset-2">
                                {e.group.name}
                              </Link>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-baseline gap-2 sm:block sm:text-right">
                            <p className="font-medium tabular-nums">{formatPaise(e.amountPaise)}</p>
                            <p className="text-xs text-slate-500">
                              {e.paidBy.id === user.id ? 'you paid' : `${e.paidBy.name.split(' ')[0]} paid`}
                              {e.mySharePaise > 0 && ` · your share ${formatPaise(e.mySharePaise)}`}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card title="By category" className="lg:col-span-2">
                  <CategoryBreakdown spending={spending} />
                </Card>
              </div>
            </>
          )
        }
      </QueryState>
    </div>
  );
}
