import { register, validUser } from './auth.js';
import { query } from './db.js';

export async function signUp(app, email, { admin = false } = {}) {
  const res = await register(app, validUser({ email, name: email.split('@')[0] }));
  if (res.status !== 201) throw new Error(`signUp failed: ${res.status}`);
  const { user, accessToken } = res.body.data;
  // The role is read from the database on every request, so promoting directly in the DB takes effect at once.
  if (admin) await query("UPDATE users SET role = 'admin' WHERE id = $1", [user.id]);
  return { id: user.id, token: accessToken, email };
}
