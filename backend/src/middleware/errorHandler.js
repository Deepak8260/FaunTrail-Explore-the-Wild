import { config } from '../config/index.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/response.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.path}`, 'NOT_FOUND');
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) return sendError(res, err.status, err.message, err.code, err.details);
  if (err.type === 'entity.parse.failed') return sendError(res, 400, 'Malformed JSON body', 'INVALID_JSON');
  if (err.type === 'entity.too.large') return sendError(res, 413, 'Request body too large', 'PAYLOAD_TOO_LARGE');
  // Unexpected: log for operators, but never send internals (stack, SQL, secrets) to the client.
  if (config.isProduction) console.error(`Unhandled error: ${err.message}`);
  else if (!config.isTest) console.error(err);
  return sendError(res, 500, 'Internal server error', 'INTERNAL_ERROR');
}
