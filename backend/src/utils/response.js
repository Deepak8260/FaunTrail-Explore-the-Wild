export function sendSuccess(res, data = {}, status = 200) {
  return res.status(status).json({ success: true, data });
}

export function sendError(res, status, message, code, details) {
  const error = { message, code };
  if (details) error.details = details;
  return res.status(status).json({ success: false, error });
}
