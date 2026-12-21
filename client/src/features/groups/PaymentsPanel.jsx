import { useState } from 'react';
import QueryState from '../../components/QueryState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Card from '../../components/ui/Card.jsx';
import { formatDate } from '../../lib/dates.js';
import { formatPaise } from '../../lib/money.js';
import { useDeleteSettlement, useSettlements } from './queries.js';

/** Payments members have recorded paying each other back. */
export default function PaymentsPanel({ groupId, me }) {
  const settlements = useSettlements(groupId);
  const deleteSettlement = useDeleteSettlement(groupId);
  const [error, setError] = useState(null);
  const name = (person) => (person.id === me ? 'You' : person.name);

  async function handleDelete(s) {
    if (!window.confirm(`Delete the payment of ${formatPaise(s.amountPaise)} from ${s.from.name} to ${s.to.name}?`)) {
      return;
    }
    setError(null);
    try {
      await deleteSettlement.mutateAsync(s.id);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Card title="Payments">
      {error && (
        <Alert title="Couldn't delete the payment" className="mb-3">
          {error}
        </Alert>
      )}
      <QueryState query={settlements} errorTitle="Couldn't load payments">
        {(items) =>
          items.length === 0 ? (
            <p className="text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <ul className="-my-2 divide-y divide-slate-100">
              {items.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p>
                      <span className="font-medium">{name(s.from)}</span> paid{' '}
                      <span className="font-medium">{name(s.to)}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(s.date)}
                      {s.note && ` · ${s.note}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold tabular-nums">{formatPaise(s.amountPaise)}</p>
                    <button
                      type="button"
                      onClick={() => handleDelete(s)}
                      aria-label={`Delete the payment of ${formatPaise(s.amountPaise)} from ${s.from.name} to ${s.to.name}`}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </Card>
  );
}
