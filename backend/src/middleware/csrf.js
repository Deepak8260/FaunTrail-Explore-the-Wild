import { config } from '../config/index.js';
import { forbidden } from '../utils/AppError.js';

// Protects the cookie-authenticated endpoints (refresh, logout).
// 1) A custom header is required. Browsers cannot add it on cross-site requests without a CORS preflight,
//    which our strict CORS policy refuses.
// 2) If the browser sends an Origin, it must be an allowed frontend origin.
// Other API calls use a Bearer header, not cookies, so they are not CSRF-prone.
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'FaunTrail';

export function csrfProtection(req, res, next) {
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) throw forbidden('Missing CSRF protection header', 'CSRF_REJECTED');
  const origin = req.get('origin');
  if (origin && !config.corsOrigins.includes(origin)) throw forbidden('Origin not allowed', 'CSRF_REJECTED');
  next();
}
