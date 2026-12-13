import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_ENDPOINT: z.string().optional(),
  // Only when the backend reaches storage by an address the browser cannot use (e.g. http://storage:9000 inside Docker):
  // presigned links are then built for this browser-reachable address instead.
  STORAGE_PUBLIC_ENDPOINT: z.string().optional(),
  STORAGE_REGION: z.string().min(1).default('us-east-1'),
  STORAGE_BUCKET: z.string().min(1),
  STORAGE_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  STORAGE_ACCESS_KEY_ID: z.string().optional(),
  STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  STORAGE_PUBLIC_BASE_URL: z.string().min(1),
});

let cached;
export function getStorageConfig() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid storage environment variables: ${details}`);
  }
  const e = parsed.data;
  const hasKeys = Boolean(e.STORAGE_ACCESS_KEY_ID && e.STORAGE_SECRET_ACCESS_KEY);
  if (e.STORAGE_PROVIDER === 'local' && (!e.STORAGE_ENDPOINT || !hasKeys)) {
    throw new Error('Local storage requires STORAGE_ENDPOINT, STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY');
  }
  // AWS: credentials come from the EC2 instance role via the SDK default chain. Static keys are refused outright.
  if (e.STORAGE_PROVIDER === 's3' && (e.STORAGE_ACCESS_KEY_ID || e.STORAGE_SECRET_ACCESS_KEY)) {
    throw new Error('STORAGE_PROVIDER=s3 must not use static keys: leave STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY empty and use the instance role');
  }
  cached = Object.freeze({
    provider: e.STORAGE_PROVIDER,
    endpoint: e.STORAGE_ENDPOINT || undefined,
    publicEndpoint: e.STORAGE_PUBLIC_ENDPOINT || undefined,
    region: e.STORAGE_REGION,
    bucket: e.STORAGE_BUCKET,
    forcePathStyle: e.STORAGE_FORCE_PATH_STYLE,
    // Empty in AWS: the SDK then resolves credentials from the EC2 instance role.
    credentials: hasKeys
      ? { accessKeyId: e.STORAGE_ACCESS_KEY_ID, secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY }
      : undefined,
    publicBaseUrl: e.STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, ''),
  });
  return cached;
}

// URL building needs only the public base URL, not credentials, so it is parsed separately.
export function getPublicBaseUrl() {
  const parsed = z.string().min(1).safeParse(process.env.STORAGE_PUBLIC_BASE_URL);
  if (!parsed.success) throw new Error('Missing or invalid storage environment variables: STORAGE_PUBLIC_BASE_URL');
  return parsed.data.replace(/\/+$/, '');
}
