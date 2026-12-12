import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import * as authService from '../services/authService';
import { tokenStore, sessionHint } from '../services/tokenStore';

// status: 'loading' (restoring a session) | 'authenticated' | 'anonymous'
//         | 'unavailable' (a session probably exists, but the server could not be reached to confirm it: not the same as signed out)
export default function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => ({ status: sessionHint.has() ? 'loading' : 'anonymous', user: null }));
  const [notice, setNotice] = useState('');

  // One implementation of "restore the session from the refresh cookie", used on page load and by the Retry buttons.
  const restore = useCallback((isCurrent = () => true) => {
    return authService.restoreSession().then(
      (user) => { if (isCurrent()) setAuth({ status: 'authenticated', user }); },
      (error) => {
        if (!isCurrent()) return;
        // Only a rejected refresh token means "signed out". A network or server failure must not log the user out.
        if (error?.response?.status === 401) {
          sessionHint.clear();
          setAuth({ status: 'anonymous', user: null });
        } else {
          setAuth({ status: 'unavailable', user: null });
        }
      }
    );
  }, []);

  const retrySession = useCallback(() => {
    setAuth({ status: 'loading', user: null });
    return restore();
  }, [restore]);

  useEffect(() => {
    tokenStore.onExpired((message) => {
      setAuth({ status: 'anonymous', user: null });
      setNotice(message);
    });
    if (!sessionHint.has()) return undefined;
    let active = true;
    restore(() => active);
    return () => { active = false; };
  }, [restore]);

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
    () => ({ ...auth, isAdmin: auth.user?.role === 'admin', notice, clearNotice, login, register, logout, retrySession }),
    [auth, notice, clearNotice, login, register, logout, retrySession]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
