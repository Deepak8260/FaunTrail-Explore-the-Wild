// Maps the API's validation details ([{ field, message }]) onto form fields.
export function fieldErrorsFrom(error) {
  const out = {};
  for (const d of error?.details ?? []) if (d?.field && !out[d.field]) out[d.field] = d.message;
  return out;
}

// Only follow redirects to pages inside this app ("/path"), never to another site ("//evil.com" or "https://...").
export function safeRedirect(from) {
  const path = from ? `${from.pathname ?? ''}${from.search ?? ''}` : '';
  return path.startsWith('/') && !path.startsWith('//') ? path : '/';
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function passwordProblem(password) {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (new TextEncoder().encode(password).length > 72) return 'Password must be at most 72 bytes';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must contain at least one letter and one number';
  return '';
}
