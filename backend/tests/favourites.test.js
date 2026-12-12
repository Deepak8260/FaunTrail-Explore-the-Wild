import './helpers/env.js';
import { test, before, beforeEach, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDatabase, resetData, query, closePool } from './helpers/db.js';
import { seedWildlife, animalIdBySlug } from './helpers/wildlife.js';
import { register, validUser } from './helpers/auth.js';

const app = createApp();
before(async () => { await setupTestDatabase(); await seedWildlife(); });
beforeEach(resetData); // truncates users (and, by cascade, favourites); wildlife data stays
after(closePool);

const signUp = async (email) => {
  const res = await register(app, validUser({ email }));
  assert.equal(res.status, 201);
  return { token: res.body.data.accessToken, id: res.body.data.user.id };
};
const call = (method, path, token) => {
  const r = request(app)[method](`/api/v1/favourites${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
const slugsOf = (res) => res.body.data.favourites.map((f) => f.animal.slug);

describe('authentication is required', () => {
  test('all favourites endpoints return 401 without a token', async () => {
    const tiger = await animalIdBySlug('bengal-tiger');
    for (const [method, path] of [['get', ''], ['post', `/${tiger}`], ['delete', `/${tiger}`]]) {
      const res = await call(method, path);
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.body.error.code, 'UNAUTHORIZED');
    }
  });

  test('401 for an invalid token', async () => {
    assert.equal((await call('get', '', 'garbage.token.value')).status, 401);
  });

  test('401 after logout (session revoked)', async () => {
    const reg = await register(app);
    const cookie = reg.headers['set-cookie'][0].split(';')[0];
    await request(app).post('/api/v1/auth/logout').set('X-Requested-With', 'FaunTrail').set('Cookie', cookie);
    assert.equal((await call('get', '', reg.body.data.accessToken)).status, 401);
  });
});

describe('add, list and remove', () => {
  test('a new user has no favourites', async () => {
    const { token } = await signUp('a@example.com');
    const res = await call('get', '', token);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.favourites, []);
  });

  test('adds a favourite (201), lists it with the animal summary, then removes it', async () => {
    const { token } = await signUp('a@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');

    const added = await call('post', `/${tiger}`, token);
    assert.equal(added.status, 201);
    assert.equal(added.body.data.favourite.animalId, tiger);
    assert.ok(added.body.data.favourite.createdAt);

    const list = await call('get', '', token);
    assert.equal(list.body.data.favourites.length, 1);
    const f = list.body.data.favourites[0];
    assert.deepEqual(Object.keys(f).sort(), ['animal', 'createdAt']);
    assert.equal(f.animal.commonName, 'Bengal Tiger');
    assert.equal(f.animal.category.name, 'Mammals');
    assert.ok(f.animal.primaryImage.url.endsWith('/animals/bengal-tiger/primary.svg'));

    const removed = await call('delete', `/${tiger}`, token);
    assert.equal(removed.status, 200);
    assert.deepEqual(removed.body.data, { animalId: tiger, removed: true });
    assert.deepEqual((await call('get', '', token)).body.data.favourites, []);
  });

  test('lists favourites newest first', async () => {
    const { token } = await signUp('a@example.com');
    for (const slug of ['red-fox', 'clownfish', 'king-cobra']) {
      assert.equal((await call('post', `/${await animalIdBySlug(slug)}`, token)).status, 201);
    }
    assert.deepEqual(slugsOf(await call('get', '', token)), ['king-cobra', 'clownfish', 'red-fox']);
  });

  test('no snake_case keys in favourites responses', async () => {
    const { token } = await signUp('a@example.com');
    await call('post', `/${await animalIdBySlug('red-fox')}`, token);
    assert.ok(!/"[a-z]+_[a-z_]+":/.test(JSON.stringify((await call('get', '', token)).body)));
  });
});

describe('duplicates and missing records', () => {
  test('adding the same favourite twice is rejected with 409 and creates only one row', async () => {
    const { token, id } = await signUp('a@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    assert.equal((await call('post', `/${tiger}`, token)).status, 201);
    const dup = await call('post', `/${tiger}`, token);
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'ALREADY_FAVOURITED');
    assert.equal((await query('SELECT count(*)::int AS n FROM favourites WHERE user_id = $1', [id])).rows[0].n, 1);
  });

  test('simultaneous duplicate requests create exactly one favourite (database constraint)', async () => {
    const { token, id } = await signUp('a@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    const results = await Promise.all(Array.from({ length: 6 }, () => call('post', `/${tiger}`, token)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 5);
    assert.equal(results.filter((r) => r.status === 500).length, 0);
    assert.equal((await query('SELECT count(*)::int AS n FROM favourites WHERE user_id = $1', [id])).rows[0].n, 1);
  });

  test('the database itself refuses a duplicate even if the API were bypassed', async () => {
    const { id } = await signUp('a@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    await query('INSERT INTO favourites (user_id, animal_id) VALUES ($1, $2)', [id, tiger]);
    await assert.rejects(query('INSERT INTO favourites (user_id, animal_id) VALUES ($1, $2)', [id, tiger]), /favourites_user_animal_key/);
  });

  test('favouriting an unknown animal returns 404 ANIMAL_NOT_FOUND', async () => {
    const { token } = await signUp('a@example.com');
    const res = await call('post', '/999999', token);
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'ANIMAL_NOT_FOUND');
  });

  test('removing a favourite that does not exist returns 404 FAVOURITE_NOT_FOUND, every time', async () => {
    const { token } = await signUp('a@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    for (const id of [tiger, 999999]) {
      const res = await call('delete', `/${id}`, token);
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, 'FAVOURITE_NOT_FOUND');
    }
    await call('post', `/${tiger}`, token);
    assert.equal((await call('delete', `/${tiger}`, token)).status, 200);
    assert.equal((await call('delete', `/${tiger}`, token)).status, 404, 'second delete is a 404, consistently');
  });

  for (const bad of ['abc', '0', '-1', '1.5', '99999999999999999999']) {
    test(`rejects invalid animal id "${bad}" with 400`, async () => {
      const { token } = await signUp('a@example.com');
      for (const method of ['post', 'delete']) {
        const res = await call(method, `/${bad}`, token);
        assert.equal(res.status, 400, method);
        assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      }
    });
  }
});

describe('users can only touch their own favourites', () => {
  test("one user's favourites never appear in another user's list", async () => {
    const a = await signUp('a@example.com');
    const b = await signUp('b@example.com');
    await call('post', `/${await animalIdBySlug('bengal-tiger')}`, a.token);
    await call('post', `/${await animalIdBySlug('red-fox')}`, b.token);
    assert.deepEqual(slugsOf(await call('get', '', a.token)), ['bengal-tiger']);
    assert.deepEqual(slugsOf(await call('get', '', b.token)), ['red-fox']);
  });

  test("a user cannot remove another user's favourite", async () => {
    const a = await signUp('a@example.com');
    const b = await signUp('b@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    await call('post', `/${tiger}`, a.token);
    const res = await call('delete', `/${tiger}`, b.token);
    assert.equal(res.status, 404, "B has no such favourite, so A's is invisible to B");
    assert.deepEqual(slugsOf(await call('get', '', a.token)), ['bengal-tiger'], "A's favourite is untouched");
  });

  test('two users can favourite the same animal independently', async () => {
    const a = await signUp('a@example.com');
    const b = await signUp('b@example.com');
    const tiger = await animalIdBySlug('bengal-tiger');
    assert.equal((await call('post', `/${tiger}`, a.token)).status, 201);
    assert.equal((await call('post', `/${tiger}`, b.token)).status, 201);
    await call('delete', `/${tiger}`, a.token);
    assert.deepEqual(slugsOf(await call('get', '', b.token)), ['bengal-tiger']);
  });

  test('a userId in the query string or body is ignored: the signed-in user is always used', async () => {
    const a = await signUp('a@example.com');
    const b = await signUp('b@example.com');
    const fox = await animalIdBySlug('red-fox');
    const res = await request(app).post(`/api/v1/favourites/${fox}?userId=${b.id}`).set('Authorization', `Bearer ${a.token}`).send({ userId: b.id });
    assert.equal(res.status, 201);
    assert.deepEqual(slugsOf(await call('get', '', a.token)), ['red-fox']);
    assert.deepEqual(slugsOf(await call('get', '', b.token)), []);
  });

  test('deleting a user removes their favourites', async () => {
    const a = await signUp('a@example.com');
    await call('post', `/${await animalIdBySlug('red-fox')}`, a.token);
    await query('DELETE FROM users WHERE id = $1', [a.id]);
    assert.equal((await query('SELECT count(*)::int AS n FROM favourites')).rows[0].n, 0);
  });
});
