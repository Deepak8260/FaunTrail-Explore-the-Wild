import './helpers/env.js';
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { getPool } from '../src/database/pool.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config/index.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { CSRF, validUser, register, login, me, cookieOf, cookieValue } from './helpers/auth.js';

const app = createApp();
before(setupTestDatabase);
beforeEach(resetData);
after(closePool);

const signRaw = (claims, opts = {}) =>
  jwt.sign(claims, config.auth.jwtSecret, { algorithm: 'HS256', issuer: config.auth.issuer, audience: config.auth.audience, ...opts });

describe('registration', () => {
  test('creates a user with role "user", a hashed password and a session', async () => {
    const res = await register(app);
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    const { user, accessToken } = res.body.data;
    assert.equal(user.role, 'user');
    assert.equal(user.email, 'test@example.com');
    assert.ok(typeof accessToken === 'string' && accessToken.split('.').length === 3);
    assert.ok(cookieOf(res), 'refresh cookie is set');

    const { rows } = await query('SELECT password_hash, role FROM users WHERE id = $1', [user.id]);
    assert.match(rows[0].password_hash, /^\$2[aby]\$/, 'stored as a bcrypt hash');
    assert.notEqual(rows[0].password_hash, 'Password123');
    assert.equal(rows[0].role, 'user');
  });

  test('never returns password data', async () => {
    const res = await register(app);
    const text = JSON.stringify(res.body).toLowerCase();
    assert.ok(!text.includes('password') && !text.includes('hash'));
  });

  test('normalises email (trim + lowercase)', async () => {
    const res = await register(app, validUser({ email: '  Test@Example.COM ' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.email, 'test@example.com');
  });

  test('rejects a "role" field instead of accepting it (no self-promotion)', async () => {
    const res = await register(app, { ...validUser(), role: 'admin' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0);
  });

  test('rejects any unknown field', async () => {
    assert.equal((await register(app, { ...validUser(), isAdmin: true })).status, 400);
  });

  test('rejects duplicate email, case-insensitively', async () => {
    assert.equal((await register(app)).status, 201);
    const dup = await register(app, validUser({ email: 'TEST@example.com', name: 'Other' }));
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'EMAIL_TAKEN');
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 1);
  });

  test('concurrent duplicate registrations create exactly one account', async () => {
    const results = await Promise.all([1, 2, 3, 4].map(() => register(app)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 3);
  });

  for (const [label, body, field] of [
    ['invalid email', validUser({ email: 'not-an-email' }), 'email'],
    ['short password', validUser({ password: 'Ab1' }), 'password'],
    ['password without a number', validUser({ password: 'onlyletters' }), 'password'],
    ['password without a letter', validUser({ password: '12345678' }), 'password'],
    ['password over 72 bytes', validUser({ password: 'a1'.repeat(40) }), 'password'],
    ['empty name', validUser({ name: '   ' }), 'name'],
    ['missing fields', {}, 'name'],
  ]) {
    test(`rejects ${label} with field-level details`, async () => {
      const res = await register(app, body);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.details.some((d) => d.field === field), JSON.stringify(res.body.error.details));
    });
  }

  test('SQL metacharacters in input are treated as data', async () => {
    const res = await register(app, validUser({ name: "Robert'); DROP TABLE users;--" }));
    assert.equal(res.status, 201);
    assert.equal((await query('SELECT count(*)::int AS n FROM users')).rows[0].n, 1);
  });
});

describe('login', () => {
  beforeEach(async () => { assert.equal((await register(app)).status, 201); });

  test('succeeds with correct credentials (email is case-insensitive)', async () => {
    const res = await login(app, { email: 'TEST@example.com', password: 'Password123' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, 'test@example.com');
    assert.ok(res.body.data.accessToken);
    assert.ok(cookieOf(res));
  });

  test('fails with a wrong password', async () => {
    const res = await login(app, { email: 'test@example.com', password: 'WrongPassword1' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
    assert.ok(!cookieOf(res));
  });

  test('gives the same response for an unknown email (no account enumeration)', async () => {
    const wrongPw = await login(app, { email: 'test@example.com', password: 'WrongPassword1' });
    const unknown = await login(app, { email: 'nobody@example.com', password: 'WrongPassword1' });
    assert.equal(unknown.status, 401);
    assert.deepEqual(unknown.body, wrongPw.body);
  });

  test('rejects malformed bodies', async () => {
    assert.equal((await login(app, { email: 'test@example.com' })).status, 400);
    assert.equal((await login(app, { email: 'test@example.com', password: 'x', role: 'admin' })).status, 400);
  });

  test('an object password is rejected, not coerced (NoSQL-style injection shape)', async () => {
    assert.equal((await login(app, { email: 'test@example.com', password: { $ne: '' } })).status, 400);
  });
});

describe('current user and access tokens', () => {
  test('GET /auth/me returns the user without password data', async () => {
    const { body } = await register(app);
    const res = await me(app, body.data.accessToken);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, 'test@example.com');
    const text = JSON.stringify(res.body).toLowerCase();
    assert.ok(!text.includes('password') && !text.includes('hash'));
  });

  test('requires a token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  for (const [label, header] of [
    ['garbage token', 'Bearer not-a-jwt'],
    ['wrong scheme', 'Basic abc'],
    ['empty bearer', 'Bearer '],
  ]) {
    test(`rejects ${label}`, async () => {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', header);
      assert.equal(res.status, 401);
    });
  }

  test('rejects an expired token with TOKEN_EXPIRED', async () => {
    const { body } = await register(app);
    const sid = jwt.decode(body.data.accessToken).sid;
    const expired = signRaw({ sid, exp: Math.floor(Date.now() / 1000) - 60 }, { subject: String(body.data.user.id) });
    const res = await me(app, expired);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  test('rejects a token signed with the wrong secret', async () => {
    const { body } = await register(app);
    const forged = jwt.sign({ sid: 1 }, 'x'.repeat(40), { algorithm: 'HS256', subject: String(body.data.user.id), issuer: config.auth.issuer, audience: config.auth.audience, expiresIn: 600 });
    const res = await me(app, forged);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_TOKEN');
  });

  test('rejects an unsigned ("alg: none") token', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1', sid: 1, iss: config.auth.issuer, aud: config.auth.audience, exp: Math.floor(Date.now() / 1000) + 600 })}.`;
    assert.equal((await me(app, none)).status, 401);
  });

  test('rejects a token with the wrong audience or issuer', async () => {
    const { body } = await register(app);
    const sid = jwt.decode(body.data.accessToken).sid;
    const base = { subject: String(body.data.user.id), expiresIn: 600, algorithm: 'HS256' };
    const wrongAud = jwt.sign({ sid }, config.auth.jwtSecret, { ...base, issuer: config.auth.issuer, audience: 'someone-else' });
    const wrongIss = jwt.sign({ sid }, config.auth.jwtSecret, { ...base, issuer: 'evil', audience: config.auth.audience });
    assert.equal((await me(app, wrongAud)).status, 401);
    assert.equal((await me(app, wrongIss)).status, 401);
  });

  test('rejects a token whose user was deleted', async () => {
    const { body } = await register(app);
    await query('DELETE FROM users WHERE id = $1', [body.data.user.id]);
    const res = await me(app, body.data.accessToken);
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'SESSION_ENDED');
  });

  test('role is read from the database, not the token', async () => {
    const { body } = await register(app);
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [body.data.user.id]);
    assert.equal((await me(app, body.data.accessToken)).body.data.user.role, 'admin');
    assert.ok(!('role' in jwt.decode(body.data.accessToken)), 'token carries no role claim');
  });
});

describe('refresh cookie, rotation, logout', () => {
  test('cookie is HttpOnly, SameSite=Strict, scoped to /api/v1/auth, with an expiry', async () => {
    const c = cookieOf(await register(app));
    assert.match(c, /HttpOnly/i);
    assert.match(c, /SameSite=Strict/i);
    assert.match(c, /Path=\/api\/v1\/auth/);
    assert.match(c, /Max-Age=\d+|Expires=/i);
    assert.ok(!/Secure/i.test(c), 'not Secure over local http (documented); production enforces Secure');
  });

  test('refresh issues a new access token and rotates the refresh token', async () => {
    const reg = await register(app);
    const oldCookie = cookieValue(reg);
    const res = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', oldCookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.accessToken);
    assert.notEqual(cookieValue(res), oldCookie, 'refresh token rotated');
    assert.equal((await me(app, res.body.data.accessToken)).status, 200);
  });

  test('reusing a rotated refresh token is rejected and revokes every session of that user', async () => {
    const reg = await register(app);
    const oldCookie = cookieValue(reg);
    const first = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', oldCookie);
    assert.equal(first.status, 200);

    const replay = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', oldCookie);
    assert.equal(replay.status, 401);
    assert.equal(replay.body.error.code, 'REFRESH_TOKEN_REUSED');

    // the legitimately rotated session is also dead now
    const afterReuse = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', cookieValue(first));
    assert.equal(afterReuse.status, 401);
    assert.equal((await me(app, first.body.data.accessToken)).status, 401);
  });

  test('refresh fails without a cookie, with a bogus cookie, and when expired', async () => {
    assert.equal((await request(app).post('/api/v1/auth/refresh').set(CSRF)).body.error.code, 'REFRESH_TOKEN_MISSING');
    const bogus = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', 'ft_refresh=bogus');
    assert.equal(bogus.status, 401);
    assert.equal(bogus.body.error.code, 'INVALID_REFRESH_TOKEN');

    const reg = await register(app);
    await query("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute'");
    const expired = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', cookieValue(reg));
    assert.equal(expired.status, 401);
    assert.equal(expired.body.error.code, 'REFRESH_TOKEN_EXPIRED');
  });

  test('an access token stops working once its session expires server-side', async () => {
    const reg = await register(app);
    await query("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute'");
    assert.equal((await me(app, reg.body.data.accessToken)).status, 401);
  });

  test('a database failure during refresh does not clear the refresh cookie, a rejected token does', async (t) => {
    const cookie = cookieValue(await register(app));
    t.mock.method(console, 'error', () => {});
    const pool = getPool();
    const mocked = t.mock.method(pool, 'connect', async () => { throw new Error('connection terminated'); });
    const mockedQuery = t.mock.method(pool, 'query', async () => { throw new Error('connection terminated'); });
    const outage = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', cookie);
    assert.equal(outage.status, 500);
    assert.equal(cookieOf(outage), undefined, 'cookie left untouched during an outage');
    mocked.mock.restore();
    mockedQuery.mock.restore();
    const ok = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', cookie);
    assert.equal(ok.status, 200, 'the same cookie still works once the database is back');
    const bad = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', 'ft_refresh=bogus');
    assert.match(cookieOf(bad) ?? '', /ft_refresh=;|Expires=Thu, 01 Jan 1970/i);
  });

  test('refresh tokens are stored only as hashes', async () => {
    const reg = await register(app);
    const raw = cookieValue(reg).split('=')[1];
    const { rows } = await query('SELECT token_hash FROM refresh_tokens');
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].token_hash, raw);
    assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/);
  });

  test('logout revokes the session: the cookie and the access token both stop working immediately', async () => {
    const reg = await register(app);
    const cookie = cookieValue(reg);
    const out = await request(app).post('/api/v1/auth/logout').set(CSRF).set('Cookie', cookie);
    assert.equal(out.status, 200);
    assert.match(cookieOf(out) ?? '', /ft_refresh=;|Expires=Thu, 01 Jan 1970/i, 'cookie cleared');

    const again = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Cookie', cookie);
    assert.equal(again.status, 401);
    const gone = await me(app, reg.body.data.accessToken);
    assert.equal(gone.status, 401);
    assert.equal(gone.body.error.code, 'SESSION_ENDED');
  });

  test('logout only ends its own session; other devices stay signed in', async () => {
    await register(app);
    const a = await login(app, { email: 'test@example.com', password: 'Password123' });
    const b = await login(app, { email: 'test@example.com', password: 'Password123' });
    await request(app).post('/api/v1/auth/logout').set(CSRF).set('Cookie', cookieValue(a));
    assert.equal((await me(app, a.body.data.accessToken)).status, 401);
    assert.equal((await me(app, b.body.data.accessToken)).status, 200);
  });

  test('logout is safe to call without a session', async () => {
    assert.equal((await request(app).post('/api/v1/auth/logout').set(CSRF)).status, 200);
  });
});

describe('CSRF protection on cookie endpoints', () => {
  test('refresh and logout are rejected without the protection header', async () => {
    const reg = await register(app);
    for (const path of ['refresh', 'logout']) {
      const res = await request(app).post(`/api/v1/auth/${path}`).set('Cookie', cookieValue(reg));
      assert.equal(res.status, 403, path);
      assert.equal(res.body.error.code, 'CSRF_REJECTED');
    }
    assert.equal((await me(app, reg.body.data.accessToken)).status, 200, 'session untouched by the rejected requests');
  });

  test('rejected when the Origin is not an allowed frontend origin, even with the header', async () => {
    const reg = await register(app);
    const res = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Origin', 'https://evil.example').set('Cookie', cookieValue(reg));
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_REJECTED');
  });

  test('accepted from the configured frontend origin', async () => {
    const reg = await register(app);
    const res = await request(app).post('/api/v1/auth/refresh').set(CSRF).set('Origin', config.corsOrigins[0]).set('Cookie', cookieValue(reg));
    assert.equal(res.status, 200);
  });
});
