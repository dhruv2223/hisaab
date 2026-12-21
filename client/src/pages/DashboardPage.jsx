import { useAuth } from '../features/auth/AuthContext.jsx';

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <section>
      <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
      <p className="mt-2 text-slate-600">Your groups and balances will appear here.</p>
    </section>
  );
}
