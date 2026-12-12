import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import * as authService from '../services/authService';
import { tokenStore, sessionHint } from '../services/tokenStore';

// status: 'loading' (restoring a session) | 'authenticated' | 'anonymous'
export default function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => ({ status: sessionHint.has() ? 'loading' : 'anonymous', user: null }));
  const [notice, setNotice] = useState('');

  useEffect(() => {
    tokenStore.onExpired((message) => {
      setAuth({ status: 'anonymous', user: null });
      setNotice(message);
    });
    if (!sessionHint.has()) return undefined;
    let active = true;
    authService.restoreSession().then(
      (user) => { if (active) setAuth({ status: 'authenticated', user }); },
      (error) => {
        if (error?.response?.status === 401) sessionHint.clear();
        if (active) setAuth({ status: 'anonymous', user: null });
      }
    );
    return () => { active = false; };
  }, []);

  const login = useCallback(async (credentials) => {
    const user = await authService.login(credentials);
    setNotice('');
    setAuth({ status: 'authenticated', user });
    return user;
  }, []);

  const register = useCallback(async (details) => {
    const user = await authService.register(details);
    setNotice('');
    setAuth({ status: 'authenticated', user });
    return user;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setNotice('');
    setAuth({ status: 'anonymous', user: null });
  }, []);

  const clearNotice = useCallback(() => setNotice(''), []);

  const value = useMemo(
    () => ({ ...auth, isAdmin: auth.user?.role === 'admin', notice, clearNotice, login, register, logout }),
    [auth, notice, clearNotice, login, register, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
