import { rateLimit } from 'express-rate-limit';
import { config } from '../config/index.js';
import { sendError } from '../utils/response.js';

const handler = (req, res) => sendError(res, 429, 'Too many requests. Please try again later.', 'RATE_LIMITED');
const base = { windowMs: config.rateLimit.windowMs, standardHeaders: 'draft-7', legacyHeaders: false, handler };

// In-memory counters per client IP: correct for one backend instance. Use a shared store if scaled out.
export const generalLimiter = rateLimit({ ...base, limit: config.rateLimit.generalMax });
export const registerLimiter = rateLimit({ ...base, limit: config.rateLimit.authMax });
// Only failed logins count, so legitimate users are not locked out but guessing is throttled.
export const loginLimiter = rateLimit({ ...base, limit: config.rateLimit.authMax, skipSuccessfulRequests: true });

// Presigning and observation creation are per-IP throttled on top of the general limit and per-user caps.
export const uploadLimiter = rateLimit({ ...base, limit: config.rateLimit.uploadMax });
