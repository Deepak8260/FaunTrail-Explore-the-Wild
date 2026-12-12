export class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, code = 'BAD_REQUEST', details) => new AppError(400, message, code, details);
export const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED') => new AppError(401, message, code);
export const forbidden = (message = 'You do not have permission to do that', code = 'FORBIDDEN') => new AppError(403, message, code);
export const notFound = (message = 'Not found', code = 'NOT_FOUND') => new AppError(404, message, code);
export const conflict = (message, code = 'CONFLICT') => new AppError(409, message, code);
