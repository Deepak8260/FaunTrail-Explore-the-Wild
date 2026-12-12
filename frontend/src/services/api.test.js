import { beforeEach, expect, test, vi } from 'vitest';
import { api } from './api';
import { cookieClient } from './session';
import { tokenStore } from './tokenStore';

const ok = (config, data) => Promise.resolve({ data: { success: true, data }, status: 200, statusText: 'OK', headers: {}, config });
const fail = (config, status, code) => Promise.reject(Object.assign(new Error(code), {
  config, isAxiosError: true,
  response: { status, statusText: '', headers: {}, config, data: { success: false, error: { code, message: code } } },
}));

let refreshCalls;
let expired;

beforeEach(() => {
  refreshCalls = 0;
  expired = vi.fn();
  tokenStore.clear();
  tokenStore.onExpired(expired);
  api.defaults.adapter = (config) => (config.headers.Authorization === 'Bearer old' ? fail(config, 401, 'TOKEN_EXPIRED') : ok(config, { hello: config.headers.Authorization ?? 'anonymous' }));
  cookieClient.defaults.adapter = (config) => { refreshCalls += 1; return ok(config, { accessToken: 'new', user: { id: 1 } }); };
});

test('attaches the access token as a Bearer header', async () => {
  tokenStore.set('abc');
  expect(await api.get('/x')).toEqual({ hello: 'Bearer abc' });
});

test('an expired access token is refreshed once and the request is replayed', async () => {
  tokenStore.set('old');
  expect(await api.get('/x')).toEqual({ hello: 'Bearer new' });
  expect(refreshCalls).toBe(1);
  expect(expired).not.toHaveBeenCalled();
});

test('simultaneous expired requests share ONE refresh (a second would look like token theft)', async () => {
  tokenStore.set('old');
  const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
  expect(results.every((r) => r.hello === 'Bearer new')).toBe(true);
  expect(refreshCalls).toBe(1);
});

test('a rejected refresh ends the session and tells the app', async () => {
  tokenStore.set('old');
  cookieClient.defaults.adapter = (config) => { refreshCalls += 1; return fail(config, 401, 'REFRESH_TOKEN_EXPIRED'); };
  await expect(api.get('/x')).rejects.toMatchObject({ status: 401 });
  expect(expired).toHaveBeenCalledWith(expect.stringMatching(/expired/i));
  expect(tokenStore.get()).toBeNull();
});

test('a network failure while refreshing does not sign the user out', async () => {
  tokenStore.set('old');
  cookieClient.defaults.adapter = () => Promise.reject(Object.assign(new Error('Network Error'), { isAxiosError: true }));
  await expect(api.get('/x')).rejects.toBeTruthy();
  expect(expired).not.toHaveBeenCalled();
  expect(tokenStore.get()).toBe('old');
});

test('a revoked session (SESSION_ENDED) signs the user out', async () => {
  tokenStore.set('abc');
  api.defaults.adapter = (config) => fail(config, 401, 'SESSION_ENDED');
  await expect(api.get('/x')).rejects.toMatchObject({ code: 'SESSION_ENDED' });
  expect(expired).toHaveBeenCalled();
  expect(refreshCalls).toBe(0);
});

test('a 401 without a stored token (for example wrong password) is just an error', async () => {
  api.defaults.adapter = (config) => fail(config, 401, 'INVALID_CREDENTIALS');
  await expect(api.post('/auth/login', {})).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
  expect(refreshCalls).toBe(0);
  expect(expired).not.toHaveBeenCalled();
});

test('errors are normalised for the UI', async () => {
  api.defaults.adapter = (config) => fail(config, 409, 'EMAIL_TAKEN');
  await expect(api.post('/auth/register', {})).rejects.toEqual(expect.objectContaining({ code: 'EMAIL_TAKEN', status: 409, message: 'EMAIL_TAKEN' }));
});
