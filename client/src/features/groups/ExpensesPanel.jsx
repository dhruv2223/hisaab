import { useState } from 'react';
import { Link } from 'react-router';
import QueryState from '../../components/QueryState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { CATEGORIES, categoryLabel } from '../../lib/categories.js';
import { formatDate } from '../../lib/dates.js';
import { formatPaise } from '../../lib/money.js';
import { useDeleteExpense, useExpenses } from './queries.js';

const SPLIT_NAMES = { equal: 'split equally', exact: 'exact amounts', percentage: 'by percentage' };

function ExpenseRow({ expense, groupId, me, onDelete, deleting }) {
  const myShare = expense.splits.find((s) => s.user.id === me)?.sharePaise ?? 0;
  const payer = expense.paidBy.id === me ? 'You' : expense.paidBy.name;

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-900">{expense.description}</p>
        <p className="text-xs text-slate-500">
          {formatDate(expense.date)} · {categoryLabel(expense.category)} · {payer} paid ·{' '}
          {SPLIT_NAMES[expense.splitType]} among {expense.splits.length}
        </p>
      </div>
      <div className="text-right">
        <p className="font-semibold tabular-nums">{formatPaise(expense.amountPaise)}</p>
        <p className="text-xs text-slate-500">
          {myShare > 0 ? `your share ${formatPaise(myShare)}` : 'not in this split'}
        </p>
      </div>
      <div className="flex w-full justify-end gap-3 text-xs">
        <Link
          to={`/groups/${groupId}/expenses/${expense.id}/edit`}
          aria-label={`Edit ${expense.description}`}
          className="font-medium text-emerald-700 hover:underline"
        >
          Edit
        </Link>
        <button
          type="button"
          onClick={() => onDelete(expense)}
          disabled={deleting}
          aria-label={`Delete ${expense.description}`}
          className="font-medium text-red-700 hover:underline disabled:opacity-50"
        >
          {deleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </li>
  );
}

export default function ExpensesPanel({ groupId, me }) {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const expenses = useExpenses(groupId, { page, category });
  const deleteExpense = useDeleteExpense(groupId);
  const [deleteError, setDeleteError] = useState(null);

  async function handleDelete(expense) {
    if (!window.confirm(`Delete "${expense.description}"? Balances will be recalculated.`)) return;
    setDeleteError(null);
    try {
      await deleteExpense.mutateAsync(expense.id);
    } catch (err) {
      setDeleteError(err.message);
    }
  }

  return (
    <Card
      title="Expenses"
      actions={
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="sr-only sm:not-sr-only">Show</span>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white py-1 pr-7 pl-2 text-sm"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {deleteError && (
        <Alert title="Couldn't delete the expense" className="mb-3">
          {deleteError}
        </Alert>
      )}
      <QueryState query={expenses} loading="Loading expenses…" errorTitle="Couldn't load expenses">
        {({ expenses: items, pagination }) =>
          items.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">
              {category ? `No ${categoryLabel(category).toLowerCase()} expenses yet.` : 'No expenses yet. Add the first one.'}
            </p>
          ) : (
            <>
              <ul className="-my-3 divide-y divide-slate-100">
                {items.map((expense) => (
                  <ExpenseRow
                    key={expense.id}
                    expense={expense}
                    groupId={groupId}
                    me={me}
                    onDelete={handleDelete}
                    deleting={deleteExpense.isPending && deleteExpense.variables === expense.id}
                  />
                ))}
              </ul>
              {pagination.totalPages > 1 && (
                <nav
                  aria-label="Expense pages"
                  className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm"
                >
                  <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Newer
                  </Button>
                  <span className="text-slate-600">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Older
                  </Button>
                </nav>
              )}
            </>
          )
        }
      </QueryState>
    </Card>
  );
}
