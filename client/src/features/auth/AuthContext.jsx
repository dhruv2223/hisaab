import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo } from 'react';
import { api, ApiError } from '../../lib/api.js';

export const ME_QUERY_KEY = ['auth', 'me'];

/** The logged-in user, or null when logged out. A 401 means "logged out", not an error. */
async function fetchMe() {
  try {
    const data = await api.get('/api/auth/me');
    return data?.user ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: fetchMe,
    staleTime: 5 * 60 * 1000,
  });

  // Switch the session to `user` (null = logged out). Everything cached for the
  // previous user is dropped, but the session query itself is kept (its observer
  // stays subscribed) and set directly.
  const setSession = useCallback(
    (user) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_QUERY_KEY[0] });
      queryClient.setQueryData(ME_QUERY_KEY, user);
    },
    [queryClient],
  );

  const login = useCallback(
    async ({ email, password }) => {
      const { user } = await api.post('/api/auth/login', { email, password });
      setSession(user);
      return user;
    },
    [setSession],
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const { user } = await api.post('/api/auth/register', { name, email, password });
      setSession(user);
      return user;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout');
    setSession(null);
  }, [setSession]);

  const { data, isPending, isError, isFetching, error, refetch } = meQuery;

  const value = useMemo(
    () => ({
      user: data ?? null,
      isLoading: isPending,
      // Only an error when we have no answer at all; a failed background refetch
      // keeps the user we already know about.
      error: isError && data === undefined ? error : null,
      isFetching,
      refetch,
      login,
      register,
      logout,
    }),
    [data, isPending, isError, isFetching, error, refetch, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
