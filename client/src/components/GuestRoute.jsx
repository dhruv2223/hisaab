import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../features/auth/AuthContext.jsx';
import FullPageStatus from './FullPageStatus.jsx';

const GUEST_PATHS = new Set(['/login', '/register']);

/** Where to go once logged in: the page ProtectedRoute remembered, or home. */
export function redirectTarget(location) {
  const from = location.state?.from;
  const pathname = from?.pathname;
  // Only same-site paths: "/x" but never "//host" (protocol-relative, off-site).
  const isLocalPath = typeof pathname === 'string' && pathname.startsWith('/') && !pathname.startsWith('//');
  if (!isLocalPath || GUEST_PATHS.has(pathname)) return '/';
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
}

/**
 * For the log-in and register pages: a logged-in user is sent on. This is also how
 * a successful log-in navigates: the session updates and this redirect takes over.
 */
export default function GuestRoute({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageStatus>Checking your session…</FullPageStatus>;
  }

  if (user) {
    return <Navigate to={redirectTarget(location)} replace />;
  }

  return children ?? <Outlet />;
}
