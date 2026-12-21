import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../features/auth/AuthContext.jsx';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);

  async function handleLogout() {
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      // On success the session becomes null and ProtectedRoute redirects to /login.
      await logout();
    } catch (err) {
      setLogoutError(err.message);
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="shrink-0 text-lg font-bold text-emerald-700">
            Hisaab
          </Link>
          <div className="flex min-w-0 items-center gap-3">
            <span className="truncate text-sm text-slate-600" title={user?.name}>
              {user?.name}
            </span>
            <Button
              variant="secondary"
              onClick={handleLogout}
              loading={isLoggingOut}
              loadingText="Logging out…"
              className="shrink-0"
            >
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {logoutError && (
          <Alert title="Couldn't log out" className="mb-4">
            {logoutError}
          </Alert>
        )}
        <Outlet />
      </main>
    </div>
  );
}
