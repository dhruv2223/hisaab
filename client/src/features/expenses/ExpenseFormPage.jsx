import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import QueryState from '../../components/QueryState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import { CATEGORIES } from '../../lib/categories.js';
import { todayInput } from '../../lib/dates.js';
import { mapApiError, sentence } from '../../lib/formErrors.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useExpense, useGroup, useSaveExpense } from '../groups/queries.js';
import {
  buildExpense,
  DESCRIPTION_MAX,
  emptyValues,
  fieldForPath,
  SPLIT_ERROR_CODES,
  splitSummary,
  valuesFromExpense,
} from './expenseForm.js';

const SPLIT_TYPES = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'percentage', label: 'Percentages' },
];

const FIELD_ORDER = ['description', 'amount', 'paidBy', 'date', 'participants'];

function SplitTypePicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="How to split" className="inline-flex rounded-md bg-slate-100 p-1">
      {SPLIT_TYPES.map((type) => (
        <label
          key={type.value}
          className={`cursor-pointer rounded px-3 py-1.5 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-700 ${
            value === type.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <input
            type="radio"
            name="splitType"
            value={type.value}
            checked={value === type.value}
            onChange={() => onChange(type.value)}
            className="sr-only"
          />
          {type.label}
        </label>
      ))}
    </div>
  );
}

function ParticipantRow({ member, values, me, update }) {
  const name = member.id === me ? `${member.name} (you)` : member.name;
  const id = `split-${member.id}`;

  if (values.splitType === 'equal') {
    return (
      <label htmlFor={id} className="flex items-center gap-3 py-1.5 text-sm">
        <input
          id={id}
          type="checkbox"
          checked={values.included[member.id] ?? false}
          onChange={(e) => update('included', member.id, e.target.checked)}
          className="size-4 rounded border-slate-300 accent-emerald-700"
        />
        {name}
      </label>
    );
  }

  const isExact = values.splitType === 'exact';
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <label htmlFor={id} className="min-w-0 truncate text-sm">
        {name}
      </label>
      <div className="relative w-32 shrink-0">
        {isExact && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-500">₹</span>}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={(isExact ? values.shares : values.percents)[member.id] ?? ''}
          onChange={(e) => update(isExact ? 'shares' : 'percents', member.id, e.target.value)}
          className={`block w-full rounded-md border border-slate-300 bg-white py-1.5 text-right text-base shadow-sm outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 sm:text-sm ${
            isExact ? 'pr-3 pl-7' : 'pr-8 pl-3'
          }`}
        />
        {!isExact && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-500">%</span>}
      </div>
    </div>
  );
}

function ExpenseForm({ group, me, expenseId, initialValues }) {
  const navigate = useNavigate();
  const saveExpense = useSaveExpense(group.id, expenseId);
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const members = group.members;

  // Editing a field clears the server's error for it; the client check takes over.
  const clearError = (field) =>
    setErrors((e) => {
      if (!(field in e)) return e;
      const next = { ...e };
      delete next[field];
      return next;
    });
  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    clearError(field);
  };
  const update = (field, memberId, value) => {
    setValues((v) => ({ ...v, [field]: { ...v[field], [memberId]: value } }));
    clearError('participants');
  };

  // After the first submit, re-check as the user types, so fixed errors clear.
  const shownErrors = submitted ? { ...buildExpense(values, members).errors, ...errors } : errors;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    setErrors({});
    setFormError(null);
    const { errors: clientErrors, body } = buildExpense(values, members);
    if (!body) {
      const first = FIELD_ORDER.find((f) => clientErrors[f]);
      document.getElementById(first === 'participants' ? 'split-heading' : `expense-${first}`)?.focus();
      return;
    }
    try {
      await saveExpense.mutateAsync(body);
      navigate(`/groups/${group.id}`);
    } catch (err) {
      const mapped = mapApiError(err, fieldForPath);
      const fieldErrors = Object.fromEntries(
        Object.entries(mapped.fieldErrors).map(([field, message]) => [field, sentence(message)]),
      );
      let message = mapped.formError;
      if (SPLIT_ERROR_CODES.has(err.code) || ['PAYER_NOT_MEMBER', 'PARTICIPANT_NOT_MEMBER'].includes(err.code)) {
        fieldErrors[err.code === 'PAYER_NOT_MEMBER' ? 'paidBy' : 'participants'] = err.message;
        message = null;
      }
      setErrors(fieldErrors);
      setFormError(message);
    }
  }

  const summary = splitSummary(values, members);

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {formError && <Alert>{formError}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id="expense-description"
          label="What was it for?"
          placeholder="Groceries, electricity bill…"
          value={values.description}
          onChange={set('description')}
          error={shownErrors.description}
          maxLength={DESCRIPTION_MAX + 20}
          className="sm:col-span-2"
        />
        <Input
          id="expense-amount"
          label="Amount (₹)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={values.amount}
          onChange={set('amount')}
          error={shownErrors.amount}
        />
        <Select id="expense-paidBy" label="Paid by" value={values.paidBy} onChange={set('paidBy')} error={shownErrors.paidBy}>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === me ? `${m.name} (you)` : m.name}
            </option>
          ))}
        </Select>
        <Select id="expense-category" label="Category" value={values.category} onChange={set('category')} error={shownErrors.category}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        <Input
          id="expense-date"
          label="Date"
          type="date"
          max={todayInput()}
          value={values.date}
          onChange={set('date')}
          error={shownErrors.date}
        />
      </div>

      <div
        role="group"
        aria-labelledby="split-heading"
        aria-describedby={shownErrors.participants ? 'split-summary split-error' : 'split-summary'}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="split-heading" tabIndex={-1} className="text-sm font-medium text-slate-700 outline-none">
            Split between
          </h2>
          <SplitTypePicker
            value={values.splitType}
            onChange={(splitType) => {
              setValues((v) => ({ ...v, splitType }));
              clearError('participants');
            }}
          />
        </div>
        <div className={`divide-y divide-slate-100 rounded-md border px-3 py-1 ${shownErrors.participants ? 'border-red-500' : 'border-slate-200'}`}>
          {members.map((member) => (
            <ParticipantRow key={member.id} member={member} values={values} me={me} update={update} />
          ))}
        </div>
        <p id="split-summary" aria-live="polite" className="text-xs text-slate-500">
          {summary}
        </p>
        {shownErrors.participants && (
          <p id="split-error" className="text-sm text-red-600">
            {shownErrors.participants}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <Button variant="secondary" onClick={() => navigate(`/groups/${group.id}`)}>
          Cancel
        </Button>
        <Button type="submit" loading={saveExpense.isPending} loadingText="Saving…">
          {expenseId ? 'Save changes' : 'Add expense'}
        </Button>
      </div>
    </form>
  );
}

export default function ExpenseFormPage() {
  const { groupId, expenseId } = useParams();
  const { user } = useAuth();
  const group = useGroup(groupId);
  const expense = useExpense(groupId, expenseId, { enabled: Boolean(expenseId) });
  const isEdit = Boolean(expenseId);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to={`/groups/${groupId}`} className="text-sm text-slate-600 hover:text-slate-900">
        ← Back to the group
      </Link>
      <Card as="div">
        <h1 className="mb-4 text-xl font-semibold">{isEdit ? 'Edit expense' : 'Add an expense'}</h1>
        <QueryState query={group} errorTitle="Couldn't load the group">
          {(groupData) =>
            isEdit ? (
              <QueryState query={expense} errorTitle="Couldn't load the expense">
                {(expenseData) => (
                  <ExpenseForm
                    group={groupData}
                    me={user.id}
                    expenseId={expenseId}
                    initialValues={valuesFromExpense(expenseData, groupData.members)}
                  />
                )}
              </QueryState>
            ) : (
              <ExpenseForm group={groupData} me={user.id} initialValues={emptyValues(groupData.members, user.id)} />
            )
          }
        </QueryState>
      </Card>
    </div>
  );
}
