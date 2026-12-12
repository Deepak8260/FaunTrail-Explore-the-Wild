import 'dotenv/config';
import { z } from 'zod';

const int = (def, min = 1) => z.coerce.number().int().min(min).default(def);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  // Number of reverse proxies in front of the API (ALB/CloudFront); 0 locally. Needed for correct client IPs.
  TRUST_PROXY: int(0, 0),
  BODY_LIMIT: z.string().default('100kb'),

  // --- Authentication ---
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_ISSUER: z.string().default('fauntrail'),
  JWT_AUDIENCE: z.string().default('fauntrail-web'),
  ACCESS_TOKEN_TTL_MINUTES: int(15),
  REFRESH_TOKEN_TTL_DAYS: int(7),
  BCRYPT_ROUNDS: int(12, 4),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),

  // --- Uploads and private images ---
  UPLOAD_MAX_BYTES: z.coerce.number().int().min(1024).max(25 * 1024 * 1024).default(5 * 1024 * 1024),
  UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  UPLOAD_INTENT_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
  UPLOAD_MAX_PENDING_PER_USER: int(20),
  PRIVATE_READ_URL_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),

  // --- Rate limiting (per client IP, in-memory) ---
  RATE_LIMIT_WINDOW_MINUTES: int(15),
  RATE_LIMIT_GENERAL_MAX: int(300),
  RATE_LIMIT_AUTH_MAX: int(20),
  RATE_LIMIT_UPLOAD_MAX: int(30),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}
const env = parsed.data;

if (/^change-?me/i.test(env.JWT_ACCESS_SECRET)) {
  throw new Error('Invalid environment configuration: JWT_ACCESS_SECRET is still the example placeholder');
}

const isProduction = env.NODE_ENV === 'production';
const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProduction;
if (env.COOKIE_SAMESITE === 'none' && !cookieSecure) {
  throw new Error('Invalid environment configuration: COOKIE_SAMESITE=none requires secure cookies');
}
if (isProduction && !cookieSecure) {
  throw new Error('Invalid environment configuration: cookies must be Secure in production');
}

export const config = Object.freeze({
  env: env.NODE_ENV,
  isProduction,
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  apiBasePath: '/api/v1',
  corsOrigins: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
  trustProxy: env.TRUST_PROXY,
  bodyLimit: env.BODY_LIMIT,
  auth: Object.freeze({
    jwtSecret: env.JWT_ACCESS_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    accessTtlSeconds: env.ACCESS_TOKEN_TTL_MINUTES * 60,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    bcryptRounds: env.BCRYPT_ROUNDS,
    cookie: Object.freeze({
      name: 'ft_refresh',
      path: '/api/v1/auth',
      secure: cookieSecure,
      sameSite: env.COOKIE_SAMESITE,
    }),
  }),
  rateLimit: Object.freeze({
    windowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    generalMax: env.RATE_LIMIT_GENERAL_MAX,
    authMax: env.RATE_LIMIT_AUTH_MAX,
    uploadMax: env.RATE_LIMIT_UPLOAD_MAX,
  }),
  uploads: Object.freeze({
    maxBytes: env.UPLOAD_MAX_BYTES,
    urlTtlSeconds: env.UPLOAD_URL_TTL_SECONDS,
    intentTtlMs: env.UPLOAD_INTENT_TTL_MINUTES * 60 * 1000,
    maxPendingPerUser: env.UPLOAD_MAX_PENDING_PER_USER,
    maxImagesPerObservation: 5,
    privateReadTtlSeconds: env.PRIVATE_READ_URL_TTL_SECONDS,
    allowedContentTypes: Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }),
  }),
});
