import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { DEFAULT_MAX_UPLOAD_BYTES } from '@little-moments/shared';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

/** Like `bool`, but unset/empty stays undefined so a default can be derived later. */
const optionalBool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => (v === undefined || v === '' ? undefined : v === 'true' || v === '1'));

const optionalUrl = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined))
  .pipe(z.string().url().optional());

/** Optional string: unset, empty or whitespace-only becomes undefined. */
const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  WORKER_MODE: z.enum(['all', 'api', 'worker']).default('all'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean))
    // CORS is sent with credentials, so a wildcard origin would be unsafe (and browsers reject it).
    .refine((list) => !list.includes('*'), 'CORS_ORIGINS must list explicit origins, not *'),
  TRUST_PROXY: bool,

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  REDIS_PREFIX: z.string().regex(/^[a-z0-9_-]+$/i).default('lm'),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().min(1).default('little-moments-api'),
  JWT_AUDIENCE: z.string().min(1).default('little-moments-app'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  // `Secure` attribute on the web refresh-token cookie. Defaults to true in production only.
  COOKIE_SECURE: optionalBool,

  S3_ENDPOINT: optionalUrl,
  S3_PUBLIC_ENDPOINT: optionalUrl,
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(3),
  // Static keys for S3. Leave BOTH empty to use the AWS default credential chain instead
  // (on EC2: the instance's IAM role, so no long-lived keys are stored on the server).
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_FORCE_PATH_STYLE: bool,
  S3_AUTO_CREATE_BUCKET: bool,
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),

  MAX_UPLOAD_BYTES_PHOTO: z.coerce.number().int().positive().default(DEFAULT_MAX_UPLOAD_BYTES.PHOTO),
  MAX_UPLOAD_BYTES_VIDEO: z.coerce.number().int().positive().default(DEFAULT_MAX_UPLOAD_BYTES.VIDEO),
  MAX_UPLOAD_BYTES_AUDIO: z.coerce.number().int().positive().default(DEFAULT_MAX_UPLOAD_BYTES.AUDIO),

  ACCOUNT_PURGE_DELAY_DAYS: z.coerce.number().min(0).default(14),
  RATE_LIMIT_GLOBAL_PER_MIN: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().positive().default(10),
}).refine((c) => !c.S3_ACCESS_KEY_ID === !c.S3_SECRET_ACCESS_KEY, {
  message: 'set both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or leave both empty to use the IAM role',
  path: ['S3_ACCESS_KEY_ID'],
}).transform((c) => ({ ...c, COOKIE_SECURE: c.COOKIE_SECURE ?? c.NODE_ENV === 'production' }));

export type AppConfig = z.infer<typeof EnvSchema>;

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Loads `.env` (without overriding variables already set) — no dotenv dependency needed. */
export function loadDotEnv(file = resolve(process.cwd(), '.env')): void {
  if (!existsSync(file)) return;
  const parsed = parseEnv(readFileSync(file, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

let cached: AppConfig | undefined;

/** Validates process.env once. Throws (refusing to boot) with a readable list of problems. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached && env === process.env) return cached;
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${problems}`);
  }
  if (result.data.NODE_ENV === 'production' && result.data.S3_AUTO_CREATE_BUCKET) {
    throw new Error('Invalid configuration:\n  - S3_AUTO_CREATE_BUCKET must not be enabled in production');
  }
  if (env === process.env) cached = result.data;
  return result.data;
}

export function resetConfigCache(): void {
  cached = undefined;
}

export const runsApi = (c: AppConfig) => c.WORKER_MODE !== 'worker';
export const runsWorker = (c: AppConfig) => c.WORKER_MODE !== 'api';
