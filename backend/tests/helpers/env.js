// MUST be the first import of every DB-backed test file: configures the environment before the app loads.
import 'dotenv/config';

process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'fauntrail_test'; // tests never touch the development database
// Always override: values in a developer's .env must not change test behaviour.
// A test file may lower a limit afterwards, before importing the app.
process.env.BCRYPT_ROUNDS = '4';
process.env.RATE_LIMIT_AUTH_MAX = '1000';
process.env.RATE_LIMIT_GENERAL_MAX = '10000';
process.env.COOKIE_SAMESITE = 'strict';
delete process.env.COOKIE_SECURE;
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET?.length >= 32 && !/^change-?me/i.test(process.env.JWT_ACCESS_SECRET)
  ? process.env.JWT_ACCESS_SECRET
  : 'test-only-secret-test-only-secret-0123456789';

// Storage values are needed only to build image URLs and DB rows in tests (no uploads happen). Defaults keep CI working without a .env.
process.env.STORAGE_PROVIDER ??= 'local';
process.env.STORAGE_ENDPOINT ??= 'http://localhost:9000';
process.env.STORAGE_BUCKET ??= 'fauntrail-assets';
process.env.STORAGE_ACCESS_KEY_ID ??= 'test-access-key';
process.env.STORAGE_SECRET_ACCESS_KEY ??= 'test-secret-key-value';
process.env.STORAGE_PUBLIC_BASE_URL ??= 'http://localhost:9000/fauntrail-assets';
