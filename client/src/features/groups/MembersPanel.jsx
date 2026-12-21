import { useState } from 'react';
import { useNavigate } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Input from '../../components/ui/Input.jsx';
import { mapApiError, sentence } from '../../lib/formErrors.js';
import { validateEmail } from '../auth/validation.js';
import { useAddMember, useRemoveMember } from './queries.js';

/** The member list, with adding by email, removing (creator) and leaving. */
export default function MembersPanel({ group, me }) {
  const navigate = useNavigate();
  const addMember = useAddMember(group.id);
  const removeMember = useRemoveMember(group.id);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(null);
  const [error, setError] = useState(null);
  const isCreator = group.createdBy === me;

  async function handleAdd(event) {
    event.preventDefault();
    setError(null);
    const problem = validateEmail(email);
    setEmailError(problem ?? null);
    if (problem) return;
    try {
      await addMember.mutateAsync(email.trim());
      setEmail('');
    } catch (err) {
      const { fieldErrors, formError } = mapApiError(err, (path) => (path === 'email' ? 'email' : undefined));
      // USER_NOT_FOUND and ALREADY_MEMBER carry a whole-sentence message: show that.
      setEmailError(fieldErrors.email ? err.message || sentence(fieldErrors.email) : null);
      setError(formError);
    }
  }

  async function handleRemove(member) {
    const leaving = member.id === me;
    const question = leaving
      ? `Leave "${group.name}"? You'll lose access to its expenses.`
      : `Remove ${member.name} from "${group.name}"?`;
    if (!window.confirm(question)) return;
    setError(null);
    try {
      await removeMember.mutateAsync(member.id);
      if (leaving) navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Card title={`Members (${group.members.length})`}>
      {error && <Alert className="mb-3">{error}</Alert>}
      <ul className="space-y-2 text-sm">
        {group.members.map((member) => {
          const canRemove = member.id !== group.createdBy && (isCreator || member.id === me);
          return (
            <li key={member.id} className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {member.name}
                  {member.id === me && <span className="font-normal text-slate-500"> (you)</span>}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {member.email}
                  {member.id === group.createdBy && ' · created the group'}
                </p>
              </div>
              {canRemove && (
                <button
                  type="button"
                  onClick={() => handleRemove(member)}
                  disabled={removeMember.isPending}
                  aria-label={member.id === me ? `Leave ${group.name}` : `Remove ${member.name}`}
                  className="shrink-0 text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                >
                  {member.id === me ? 'Leave' : 'Remove'}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <form noValidate onSubmit={handleAdd} className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex items-start gap-2">
          <Input
            id="add-member-email"
            label="Add someone by email"
            type="email"
            autoComplete="off"
            placeholder="friend@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailError(null);
            }}
            error={emailError}
            className="flex-1"
          />
          <Button type="submit" variant="secondary" loading={addMember.isPending} className="mt-6 shrink-0">
            Add
          </Button>
        </div>
      </form>
    </Card>
  );
}
