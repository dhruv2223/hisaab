import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../features/auth/AuthContext.jsx';
import FullPageStatus from './FullPageStatus.jsx';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';

/**
 * Renders its children (or the nested routes) only for a logged-in user.
 * Logged out: redirects to /login, remembering where the user was going.
 */
export default function ProtectedRoute({ children }) {
  const { user, isLoading, error, isFetching, refetch } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageStatus>Checking your session…</FullPageStatus>;
  }

  if (error) {
    // Not a 401 (that means logged out): the server could not be asked at all.
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4">
        <Alert title="We couldn't check your session">{error.message}</Alert>
        <Button onClick={() => refetch()} loading={isFetching} loadingText="Trying again…">
          Try again
        </Button>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}
