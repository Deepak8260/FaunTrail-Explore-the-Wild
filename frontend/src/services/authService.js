import { api } from './api';
import { cookieClient, refreshSession } from './session';
import { tokenStore, sessionHint } from './tokenStore';

const signedIn = (data) => {
  tokenStore.set(data.accessToken);
  sessionHint.set();
  return data.user;
};

export const register = ({ name, email, password }) =>
  api.post('/auth/register', { name, email, password }, { skipSessionHandling: true }).then(signedIn);

export const login = ({ email, password }) =>
  api.post('/auth/login', { email, password }, { skipSessionHandling: true }).then(signedIn);

// The signed-in user as the server sees them right now.
export const getCurrentUser = ({ signal } = {}) => api.get('/auth/me', { signal }).then((d) => d.user);

// Called once on page load to restore a session from the refresh cookie. Resolves to the user, or rejects if there is none.
export const restoreSession = () => refreshSession().then((data) => { sessionHint.set(); return data.user; });

// Always ends the local session, even if the server cannot be reached.
export async function logout() {
  try { await cookieClient.post('/auth/logout'); } catch { /* the cookie will expire; local state is cleared regardless */ }
  tokenStore.clear();
  sessionHint.clear();
}
