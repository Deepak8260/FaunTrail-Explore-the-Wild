import axios from 'axios';
import { config } from '../config';
import { tokenStore } from './tokenStore';

// Used only for the two cookie endpoints. No Bearer interceptor, so it can never loop on its own failures.
// X-Requested-With is the CSRF header the backend requires on /auth/refresh and /auth/logout.
export const cookieClient = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 15000,
  withCredentials: true,
  headers: { 'X-Requested-With': 'FaunTrail' },
});

// The backend treats a refresh token used twice as theft and ends every session of that user.
// So only ONE refresh may ever be in flight: concurrent callers (several expired requests, React StrictMode's double effect)
// share the same promise, and the Web Locks API (where available) serialises refreshes across browser tabs too.
let inflight = null;

const withCrossTabLock = (fn) => (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('fauntrail-refresh', fn) : fn());

export function refreshSession() {
  if (!inflight) {
    inflight = withCrossTabLock(() => cookieClient.post('/auth/refresh'))
      .then((response) => {
        const data = response.data.data;
        tokenStore.set(data.accessToken);
        return data;
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}
