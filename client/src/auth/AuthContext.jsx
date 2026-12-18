import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth';
import { getToken, setToken, onUnauthorized } from '../api/client';
import { useToast } from '../components/Toasts.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken()); // with a stored token we first check it is still valid

  const logout = useCallback((message) => {
    setToken(null);
    setUser(null);
    if (typeof message === 'string') toast.info(message);
  }, [toast]);

  // Any 401 from the API (expired token, removed account) signs the user out.
  useEffect(() => {
    onUnauthorized(() => logout('Your session expired. Please sign in again.'));
  }, [logout]);

  useEffect(() => {
    if (!getToken()) return;
    authApi.me().then((res) => setUser(res.user)).catch(() => {}).finally(() => setReady(true));
  }, []);

  const start = useCallback((session) => {
    setToken(session.token);
    setUser(session.user);
  }, []);
  const login = useCallback(async (email, password) => start(await authApi.login(email, password)), [start]);
  const register = useCallback(async (name, email, password) => start(await authApi.register(name, email, password)), [start]);

  const value = useMemo(() => ({ user, ready, login, register, logout }), [user, ready, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
