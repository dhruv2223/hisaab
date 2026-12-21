import { Link, useLocation } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import AuthCard from './AuthCard.jsx';
import { useAuth } from './AuthContext.jsx';
import { useAuthForm } from './useAuthForm.js';
import { NAME, PASSWORD, validateRegisterForm } from './validation.js';

const FIELDS = ['name', 'email', 'password'];
const LABELS = { name: 'Name', email: 'Email', password: 'Password' };

export default function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const form = useAuthForm({
    formId: 'register',
    fields: FIELDS,
    labels: LABELS,
    validate: validateRegisterForm,
  });

  return (
    <AuthCard
      title="Create your account"
      subtitle="Split bills with flatmates and friends, and settle up without a spreadsheet."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-medium text-emerald-700 underline underline-offset-2">
            Log in
          </Link>
        </>
      }
    >
      {form.formError && <Alert className="mb-4">{form.formError}</Alert>}
      <form noValidate onSubmit={form.handleSubmit(register)} className="space-y-4">
        <Input
          label={LABELS.name}
          type="text"
          autoComplete="name"
          hint={`${NAME.MIN} to ${NAME.MAX} characters.`}
          {...form.field('name')}
        />
        <Input
          label={LABELS.email}
          type="email"
          inputMode="email"
          autoComplete="email"
          {...form.field('email')}
        />
        <Input
          label={LABELS.password}
          type="password"
          autoComplete="new-password"
          hint={`${PASSWORD.MIN} to ${PASSWORD.MAX} characters, with at least one letter and one digit.`}
          {...form.field('password')}
        />
        <Button type="submit" loading={form.isSubmitting} loadingText="Creating account…" className="w-full">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
