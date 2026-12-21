import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Input from '../../components/ui/Input.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import { mapApiError, sentence } from '../../lib/formErrors.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { validateEmail } from '../auth/validation.js';
import { useCreateGroup } from './queries.js';

const NAME = { MIN: 2, MAX: 60 };
const DESCRIPTION_MAX = 200;

/** "a@x.com, b@y.com\nc@z.com" -> ["a@x.com", "b@y.com", "c@z.com"] */
export const splitEmails = (text) => text.split(/[\s,;]+/).filter(Boolean);

function validate({ name, description, emails }, myEmail) {
  const errors = {};
  const trimmed = name.trim();
  if (trimmed.length < NAME.MIN) errors.name = `Give the group a name of at least ${NAME.MIN} characters`;
  else if (trimmed.length > NAME.MAX) errors.name = `The name can be at most ${NAME.MAX} characters`;
  if (description.trim().length > DESCRIPTION_MAX) {
    errors.description = `The description can be at most ${DESCRIPTION_MAX} characters`;
  }
  const bad = splitEmails(emails).filter((e) => validateEmail(e));
  if (bad.length) errors.emails = `Not a valid email: ${bad.join(', ')}`;
  else if (splitEmails(emails).some((e) => e.toLowerCase() === myEmail)) {
    errors.emails = "You're added automatically; leave your own email out.";
  }
  return errors;
}

export default function NewGroupPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const createGroup = useCreateGroup();
  const [values, setValues] = useState({ name: '', description: '', emails: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);

  const set = (field) => (event) => setValues((v) => ({ ...v, [field]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const clientErrors = validate(values, user.email);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) {
      document.getElementById(`group-${Object.keys(clientErrors)[0]}`)?.focus();
      return;
    }

    const memberEmails = splitEmails(values.emails);
    try {
      const group = await createGroup.mutateAsync({
        name: values.name.trim(),
        description: values.description.trim(),
        memberEmails,
      });
      navigate(`/groups/${group.id}`);
    } catch (err) {
      const { fieldErrors, formError: message } = mapApiError(err, (path) =>
        path.startsWith('memberEmails') ? 'emails' : ['name', 'description'].includes(path) ? path : undefined,
      );
      // Every unknown email gets its own line, not just the first.
      if (err.code === 'UNKNOWN_EMAILS') {
        fieldErrors.emails = err.details.map((d) => sentence(d.message)).join('\n');
      }
      setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, sentence(v)])));
      setFormError(message);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link to="/" className="text-sm text-slate-600 hover:text-slate-900">
        ← Back to dashboard
      </Link>
      <Card as="div">
        <h1 className="text-xl font-semibold">New group</h1>
        <p className="mt-1 text-sm text-slate-600">
          You can add more people later. Everyone needs a Hisaab account first.
        </p>
        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          {formError && <Alert>{formError}</Alert>}
          <Input
            id="group-name"
            label="Group name"
            placeholder="Flat 402, Goa trip…"
            value={values.name}
            onChange={set('name')}
            error={errors.name}
            maxLength={NAME.MAX + 10}
          />
          <Input
            id="group-description"
            label="Description (optional)"
            value={values.description}
            onChange={set('description')}
            error={errors.description}
          />
          <Textarea
            id="group-emails"
            label="Add people by email (optional)"
            hint="Separate emails with commas or new lines."
            placeholder="priya@example.com, rohan@example.com"
            value={values.emails}
            onChange={set('emails')}
            error={errors.emails}
            autoComplete="off"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={createGroup.isPending} loadingText="Creating…">
              Create group
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
