import * as authService from '../services/authService.js';
import { sendSuccess } from '../utils/response.js';
import { setRefreshCookie, clearRefreshCookie, getRefreshCookie } from '../utils/cookies.js';
import { notFound } from '../utils/AppError.js';

// The refresh token travels only in an HTTP-only cookie; the JSON body carries the short-lived access token.
function sessionResponse(res, session, status = 200) {
  setRefreshCookie(res, session.refreshToken);
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, { user: session.user, accessToken: session.accessToken, expiresIn: session.expiresIn }, status);
}

export async function register(req, res) {
  return sessionResponse(res, await authService.register(req.body), 201);
}

export async function login(req, res) {
  return sessionResponse(res, await authService.login(req.body));
}

export async function refresh(req, res) {
  try {
    return sessionResponse(res, await authService.refresh(getRefreshCookie(req)));
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  await authService.logout(getRefreshCookie(req));
  clearRefreshCookie(res);
  return sendSuccess(res, { loggedOut: true });
}

export async function me(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  if (!user) throw notFound('User not found', 'USER_NOT_FOUND');
  res.set('Cache-Control', 'no-store');
  return sendSuccess(res, { user });
}
