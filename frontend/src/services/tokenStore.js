// The access token lives in memory only (never localStorage), so a script injected into the page cannot read it from storage.
// The refresh token is an HTTP-only cookie the browser manages; JavaScript never sees it.
let accessToken = null;
let expiredHandler = () => {};

export const tokenStore = {
  get: () => accessToken,
  set: (token) => { accessToken = token; },
  clear: () => { accessToken = null; },
  onExpired: (handler) => { expiredHandler = handler; },
  expire: (message) => { accessToken = null; sessionHint.clear(); expiredHandler(message); },
};

// A non-secret "this browser probably has a session" flag. It only decides whether to try restoring a session on page load,
// so visitors who never signed in do not trigger a pointless (and noisy) refresh request. It grants nothing.
const HINT_KEY = 'ft_has_session';
export const sessionHint = {
  has: () => { try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } },
  set: () => { try { localStorage.setItem(HINT_KEY, '1'); } catch { /* storage unavailable: session just will not auto-restore */ } },
  clear: () => { try { localStorage.removeItem(HINT_KEY); } catch { /* ignore */ } },
};
