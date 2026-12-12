import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { closePool } from './pool.js';
import { accountFields } from '../validators/auth.js';
import { hashPassword } from '../utils/password.js';
import * as users from '../models/userModel.js';

const schema = z.object({
  ADMIN_NAME: accountFields.name,
  ADMIN_EMAIL: accountFields.email,
  ADMIN_PASSWORD: accountFields.newPassword,
});

// Development-oriented bootstrap for the FIRST admin. There is no HTTP endpoint for this by design.
// - Refuses in production unless ALLOW_PRODUCTION_ADMIN_BOOTSTRAP=true is set deliberately (see docs/authentication.md).
// - Never changes an existing account (so it cannot reset a password or promote a user by accident).
// - Never prints the password.
export async function bootstrapAdmin({ env = process.env, log = console.log } = {}) {
  if (env.NODE_ENV === 'production' && env.ALLOW_PRODUCTION_ADMIN_BOOTSTRAP !== 'true') {
    throw new Error('Refusing to create an admin in production. See docs/authentication.md for the secure procedure.');
  }
  const parsed = schema.safeParse({ ADMIN_NAME: env.ADMIN_NAME, ADMIN_EMAIL: env.ADMIN_EMAIL, ADMIN_PASSWORD: env.ADMIN_PASSWORD });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path[0]}: ${i.message}`).join('; ');
    throw new Error(`Invalid admin settings (${fields})`);
  }
  const { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;
  if (/^change-?me/i.test(password)) throw new Error('ADMIN_PASSWORD is still the example placeholder');

  const existing = await users.findByEmail(email);
  if (existing) {
    log(`An account for ${email} already exists (role: ${existing.role}). Nothing was changed.`);
    return { status: 'exists', role: existing.role };
  }
  await users.create({ name, email, passwordHash: await hashPassword(password), role: 'admin' });
  log(`Created admin account for ${email}.`);
  return { status: 'created', role: 'admin' };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await bootstrapAdmin();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
