import Balance from '../../components/Balance.jsx';
import QueryState from '../../components/QueryState.jsx';
import Card from '../../components/ui/Card.jsx';
import LinkButton from '../../components/ui/LinkButton.jsx';
import { formatPaise } from '../../lib/money.js';
import { useBalances } from './queries.js';

const firstName = (person, me) => (person.id === me ? 'You' : person.name.split(' ')[0]);

/** Each person's net balance and the payments that would settle the group. */
export default function BalancesPanel({ groupId, me }) {
  const balances = useBalances(groupId);

  return (
    <Card title="Balances">
      <QueryState query={balances} errorTitle="Couldn't load balances">
        {({ balances: rows, payments }) => (
          <div className="space-y-4">
            <ul className="space-y-1.5 text-sm">
              {rows.map((row) => (
                <li key={row.user.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {row.user.id === me ? 'You' : row.user.name}
                    {!row.isMember && <span className="ml-1 text-xs text-slate-500">(left)</span>}
                  </span>
                  <Balance netPaise={row.netPaise} you={row.user.id === me} className="shrink-0 text-right" />
                </li>
              ))}
            </ul>

            <div className="border-t border-slate-100 pt-3">
              <h3 className="text-sm font-semibold text-slate-900">Settle up</h3>
              {payments.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600">Everyone is settled up.</p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-slate-500">
                    The fewest payments Hisaab found that clear every balance.
                  </p>
                  <ul className="mt-2 space-y-2">
                    {payments.map((p) => (
                      <li
                        key={`${p.from.id}-${p.to.id}`}
                        className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="font-medium">{firstName(p.from, me)}</span>
                          {p.from.id === me ? ' pay ' : ' pays '}
                          <span className="font-medium">{firstName(p.to, me)}</span>{' '}
                          <span className="font-semibold tabular-nums">{formatPaise(p.amountPaise)}</span>
                        </span>
                        <LinkButton
                          variant="secondary"
                          className="shrink-0 px-3 py-1 text-xs"
                          to={`/groups/${groupId}/settle?${new URLSearchParams({
                            from: p.from.id,
                            to: p.to.id,
                            amount: String(p.amountPaise),
                          })}`}
                          aria-label={`Record ${p.from.name} paying ${p.to.name} ${formatPaise(p.amountPaise)}`}
                        >
                          Record
                        </LinkButton>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        )}
      </QueryState>
    </Card>
  );
}
