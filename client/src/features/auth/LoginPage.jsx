import { Link, useLocation } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import AuthCard from './AuthCard.jsx';
import { useAuth } from './AuthContext.jsx';
import { useAuthForm } from './useAuthForm.js';
import { validateLoginForm } from './validation.js';

const FIELDS = ['email', 'password'];
const LABELS = { email: 'Email', password: 'Password' };

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const form = useAuthForm({
    formId: 'login',
    fields: FIELDS,
    labels: LABELS,
    validate: validateLoginForm,
  });

  return (
    <AuthCard
      title="Log in"
      subtitle="Welcome back. Log in to see who owes whom."
      footer={
        <>
          New to Hisaab?{' '}
          {/* Pass the remembered page along, so it survives a detour via sign-up. */}
          <Link to="/register" state={location.state} className="font-medium text-emerald-700 underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      {form.formError && <Alert className="mb-4">{form.formError}</Alert>}
      {/* GuestRoute redirects once the session is set, so success needs no navigate here. */}
      <form noValidate onSubmit={form.handleSubmit(login)} className="space-y-4">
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
          autoComplete="current-password"
          {...form.field('password')}
        />
        <Button type="submit" loading={form.isSubmitting} loadingText="Signing in…" className="w-full">
          Log in
        </Button>
      </form>
    </AuthCard>
  );
}
