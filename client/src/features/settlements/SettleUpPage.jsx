import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import QueryState from '../../components/QueryState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import { todayInput } from '../../lib/dates.js';
import { mapApiError, sentence } from '../../lib/formErrors.js';
import { formatPaise, MAX_AMOUNT_PAISE, paiseToInput, parseRupees } from '../../lib/money.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useBalances, useCreateSettlement, useGroup } from '../groups/queries.js';

const NOTE_MAX = 200;

export function validatePayment({ from, to, amount, note, date }) {
  const errors = {};
  if (!from) errors.from = 'Choose who paid';
  if (!to) errors.to = 'Choose who was paid';
  else if (from === to) errors.to = 'Choose a different person from the payer';
  const amountPaise = parseRupees(amount);
  if (!amount.trim()) errors.amount = 'Enter the amount';
  else if (amountPaise === null) errors.amount = 'Enter an amount like 450 or 450.50';
  else if (amountPaise <= 0) errors.amount = 'The amount must be more than ₹0';
  else if (amountPaise > MAX_AMOUNT_PAISE) errors.amount = `The amount can be at most ${formatPaise(MAX_AMOUNT_PAISE)}`;
  if (note.trim().length > NOTE_MAX) errors.note = `Keep the note to ${NOTE_MAX} characters`;
  if (!date) errors.date = 'Choose the date';
  else if (date > todayInput()) errors.date = "The date can't be in the future";
  return { errors, amountPaise };
}

function SettleUpForm({ group, me, initial }) {
  const navigate = useNavigate();
  const balances = useBalances(group.id);
  const createSettlement = useCreateSettlement(group.id);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const label = (m) => (m.id === me ? `${m.name} (you)` : m.name);

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const { errors: clientErrors, amountPaise } = validatePayment(values);
    setErrors(clientErrors);
    const first = ['from', 'to', 'amount', 'date', 'note'].find((f) => clientErrors[f]);
    if (first) {
      document.getElementById(`payment-${first}`)?.focus();
      return;
    }
    try {
      await createSettlement.mutateAsync({
        from: values.from,
        to: values.to,
        amountPaise,
        note: values.note.trim(),
        date: values.date,
      });
      navigate(`/groups/${group.id}`);
    } catch (err) {
      const fields = ['from', 'to', 'note', 'date'];
      const mapped = mapApiError(err, (path) => (path === 'amountPaise' ? 'amount' : fields.includes(path) ? path : undefined));
      setErrors(Object.fromEntries(Object.entries(mapped.fieldErrors).map(([f, m]) => [f, sentence(m)])));
      setFormError(mapped.formError);
    }
  }

  const suggestions = balances.data?.payments ?? [];

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      {formError && <Alert>{formError}</Alert>}

      {suggestions.length > 0 && (
        <div className="rounded-md bg-slate-50 p-3 text-sm">
          <p className="font-medium text-slate-700">Suggested payments</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((p) => (
              <li key={`${p.from.id}-${p.to.id}`}>
                <button
                  type="button"
                  onClick={() => {
                    setValues((v) => ({ ...v, from: p.from.id, to: p.to.id, amount: paiseToInput(p.amountPaise) }));
                    setErrors({});
                  }}
                  className="rounded-full bg-white px-3 py-1 text-xs ring-1 ring-slate-300 hover:ring-emerald-600"
                >
                  {p.from.name.split(' ')[0]} → {p.to.name.split(' ')[0]} {formatPaise(p.amountPaise)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="payment-from" label="Who paid" value={values.from} onChange={set('from')} error={errors.from}>
          {group.members.map((m) => (
            <option key={m.id} value={m.id}>
              {label(m)}
            </option>
          ))}
        </Select>
        <Select id="payment-to" label="Who received it" value={values.to} onChange={set('to')} error={errors.to}>
          <option value="">Choose…</option>
          {group.members.map((m) => (
            <option key={m.id} value={m.id}>
              {label(m)}
            </option>
          ))}
        </Select>
        <Input
          id="payment-amount"
          label="Amount (₹)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={values.amount}
          onChange={set('amount')}
          error={errors.amount}
        />
        <Input
          id="payment-date"
          label="Date"
          type="date"
          max={todayInput()}
          value={values.date}
          onChange={set('date')}
          error={errors.date}
        />
        <Input
          id="payment-note"
          label="Note (optional)"
          placeholder="UPI, cash…"
          value={values.note}
          onChange={set('note')}
          error={errors.note}
          className="sm:col-span-2"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <Button variant="secondary" onClick={() => navigate(`/groups/${group.id}`)}>
          Cancel
        </Button>
        <Button type="submit" loading={createSettlement.isPending} loadingText="Saving…">
          Record payment
        </Button>
      </div>
    </form>
  );
}

export default function SettleUpPage() {
  const { groupId } = useParams();
  const [search] = useSearchParams();
  const { user } = useAuth();
  const group = useGroup(groupId);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link to={`/groups/${groupId}`} className="text-sm text-slate-600 hover:text-slate-900">
        ← Back to the group
      </Link>
      <Card as="div">
        <h1 className="text-xl font-semibold">Record a payment</h1>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          When someone pays another member back, record it here and both balances update.
        </p>
        <QueryState query={group} errorTitle="Couldn't load the group">
          {(data) => {
            const memberIds = new Set(data.members.map((m) => m.id));
            const pick = (id, fallback) => (id && memberIds.has(id) ? id : fallback);
            const amount = Number(search.get('amount'));
            return (
              <SettleUpForm
                group={data}
                me={user.id}
                initial={{
                  from: pick(search.get('from'), user.id),
                  to: pick(search.get('to'), ''),
                  amount: Number.isInteger(amount) && amount > 0 ? paiseToInput(amount) : '',
                  note: '',
                  date: todayInput(),
                }}
              />
            );
          }}
        </QueryState>
      </Card>
    </div>
  );
}
