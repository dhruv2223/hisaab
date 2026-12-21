import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import QueryState from '../../components/QueryState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import LinkButton from '../../components/ui/LinkButton.jsx';
import { mapApiError, sentence } from '../../lib/formErrors.js';
import { useAuth } from '../auth/AuthContext.jsx';
import BalancesPanel from './BalancesPanel.jsx';
import ExpensesPanel from './ExpensesPanel.jsx';
import MembersPanel from './MembersPanel.jsx';
import PaymentsPanel from './PaymentsPanel.jsx';
import { useDeleteGroup, useGroup, useUpdateGroup } from './queries.js';

function RenameForm({ group, onDone }) {
  const updateGroup = useUpdateGroup(group.id);
  const [name, setName] = useState(group.name);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError('Give the group a name of at least 2 characters');
      return;
    }
    try {
      await updateGroup.mutateAsync({ name: name.trim() });
      onDone();
    } catch (err) {
      const { fieldErrors, formError } = mapApiError(err, (path) => (path === 'name' ? 'name' : undefined));
      setError(fieldErrors.name ? `Name ${fieldErrors.name}` : formError);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-wrap items-start gap-2">
      <Input
        id="rename-group"
        label="Group name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={error && sentence(error)}
        className="min-w-0 flex-1"
        autoFocus
      />
      <div className="mt-6 flex gap-2">
        <Button type="submit" loading={updateGroup.isPending}>
          Save
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function GroupHeader({ group, me }) {
  const navigate = useNavigate();
  const deleteGroup = useDeleteGroup(group.id);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState(null);
  const isCreator = group.createdBy === me;

  async function handleDelete() {
    const question = `Delete "${group.name}" with all its expenses and payments? This can't be undone.`;
    if (!window.confirm(question)) return;
    try {
      await deleteGroup.mutateAsync();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-3">
      <Link to="/" className="text-sm text-slate-600 hover:text-slate-900">
        ← All groups
      </Link>
      {error && <Alert>{error}</Alert>}
      {renaming ? (
        <RenameForm group={group} onDone={() => setRenaming(false)} />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold break-words">{group.name}</h1>
            {group.description && <p className="text-sm text-slate-600">{group.description}</p>}
            <div className="mt-1 flex gap-3 text-xs">
              <button type="button" onClick={() => setRenaming(true)} className="text-slate-600 hover:underline">
                Rename
              </button>
              {isCreator && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleteGroup.isPending}
                  className="text-red-700 hover:underline disabled:opacity-50"
                >
                  {deleteGroup.isPending ? 'Deleting…' : 'Delete group'}
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton variant="secondary" to={`/groups/${group.id}/settle`}>
              Record a payment
            </LinkButton>
            <LinkButton to={`/groups/${group.id}/expenses/new`}>Add expense</LinkButton>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GroupPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const group = useGroup(groupId);

  return (
    <QueryState query={group} loading="Loading the group…" errorTitle="Couldn't open this group">
      {(data) => (
        <div className="space-y-6">
          <GroupHeader group={data} me={user.id} />
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <ExpensesPanel groupId={data.id} me={user.id} />
              <PaymentsPanel groupId={data.id} me={user.id} />
            </div>
            <div className="min-w-0 space-y-6">
              <BalancesPanel groupId={data.id} me={user.id} />
              <MembersPanel group={data} me={user.id} />
            </div>
          </div>
        </div>
      )}
    </QueryState>
  );
}
