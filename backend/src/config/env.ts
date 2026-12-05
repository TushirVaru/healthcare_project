import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const WEB_SERVED_PATTERNS = [
  `${path.sep}web${path.sep}public`,
  `${path.sep}web${path.sep}dist`,
  `${path.sep}public`,
  `${path.sep}dist`,
];

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  PUBLIC_API_BASE: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((val) =>
      val
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_TEST: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  JWT_ACCESS_TTL: z.string().min(1).default('never'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(3650),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  STORAGE_DIR: z
    .string()
    .min(1)
    .default('./storage-data')
    .refine(
      (dir) => {
        const resolved = path.resolve(dir).toLowerCase();
        return !WEB_SERVED_PATTERNS.some((pattern) => resolved.includes(pattern.toLowerCase()));
      },
      { message: 'STORAGE_DIR must not be inside any web-served folder' },
    ),
  STORAGE_SIGNING_SECRET: z
    .string()
    .min(32, 'STORAGE_SIGNING_SECRET must be at least 32 characters long'),
  BOOTSTRAP_ADMIN_NAME: z.string().min(1).optional(),
  BOOTSTRAP_ADMIN_PHONE: z.string().min(1).optional(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(1).optional(),
  DEMO_WORKER_PASSWORD: z.string().min(1).optional(),
  DEMO_ADMIN_PASSWORD: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): Env {
  return envSchema.parse(raw);
}

function loadEnv(): Env {
  dotenv.config({ quiet: true });

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    console.error(`Invalid environment configuration:\n${issues}`);
    process.exit(1);
  }

  return result.data;
}

export const env: Env = loadEnv();
