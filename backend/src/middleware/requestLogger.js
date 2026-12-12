import { config } from '../config/index.js';

// Logs method, path (no query string), status and duration only. Never headers, cookies or bodies.
export function requestLogger(req, res, next) {
  if (config.isTest) return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
}
