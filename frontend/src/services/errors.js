import axios from 'axios';

// Turns any axios error into { message, code, status, details } so screens never deal with raw axios errors.
export function normalizeError(error) {
  if (axios.isCancel(error)) return { message: 'Request cancelled', code: 'CANCELED' };
  const apiError = error?.response?.data?.error;
  return {
    message: apiError?.message || (error?.response ? 'Something went wrong' : 'Cannot reach the server. Check your connection and try again.'),
    code: apiError?.code || (error?.response ? 'HTTP_ERROR' : 'NETWORK_ERROR'),
    status: error?.response?.status,
    details: apiError?.details,
  };
}
