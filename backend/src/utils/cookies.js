import { config } from '../config/index.js';

const { name, path, secure, sameSite } = config.auth.cookie;

export function setRefreshCookie(res, token) {
  res.cookie(name, token, {
    httpOnly: true,
    secure,
    sameSite,
    path,
    maxAge: config.auth.refreshTtlSeconds * 1000,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(name, { httpOnly: true, secure, sameSite, path });
}

export const getRefreshCookie = (req) => {
  const v = req.cookies?.[name];
  return typeof v === 'string' && v.length > 0 && v.length <= 256 ? v : undefined;
};
