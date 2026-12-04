import { Readable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { buildApp, type BuildAppOptions } from '../../src/app.js';
import { parseEnv, type Env } from '../../src/config/env.js';
import type { StorageAdapter } from '../../src/storage/adapter.js';

export const TEST_ENV: Env = parseEnv({
  NODE_ENV: 'test',
  PORT: '3000',
  HOST: '127.0.0.1',
  PUBLIC_API_BASE: 'http://localhost:3000',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:5173',
  DATABASE_URL: 'postgres://app:app_dev_password@localhost:5432/healthcare_test',
  JWT_ACCESS_SECRET: 'test-jwt-access-secret-minimum-32-characters',
  JWT_ACCESS_TTL: '15m',
  REFRESH_TOKEN_TTL_DAYS: '30',
  STORAGE_DRIVER: 'local',
  STORAGE_DIR: './storage-data-test',
  STORAGE_SIGNING_SECRET: 'test-storage-signing-secret-min-32-chars',
});

export function createMockPool(shouldFail = false): Pool {
  return {
    query: async () => {
      if (shouldFail) {
        throw new Error('Database connection refused');
      }
      return { rows: [{ '?column?': 1 }] };
    },
    end: async () => undefined,
  } as unknown as Pool;
}

export function createMockStorage(shouldFail = false): StorageAdapter {
  const objects = new Map<string, Buffer>();

  return {
    driver: 'local',
    ping: async () => {
      if (shouldFail) {
        throw new Error('Storage directory not writable');
      }
    },
    createUploadUrl: async (key) => ({
      url: `http://localhost:3000/api/v1/storage/upload/mock-put-${key}`,
      expiresAt: new Date(Date.now() + 900_000),
    }),
    createDownloadUrl: async (key) => ({
      url: `http://localhost:3000/api/v1/storage/download/mock-get-${key}`,
      expiresAt: new Date(Date.now() + 300_000),
    }),
    writeObject: async (key, data) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from([]);
      objects.set(key, buf);
      return { sizeBytes: buf.byteLength, sha256: '0'.repeat(64) };
    },
    readObject: async (key) => {
      const buf = objects.get(key) ?? Buffer.from([]);
      return { stream: Readable.from(buf), sizeBytes: buf.byteLength };
    },
    headObject: async (key) => {
      const buf = objects.get(key);
      return buf ? { sizeBytes: buf.byteLength, sha256: '0'.repeat(64) } : null;
    },
    deleteObject: async (key) => {
      objects.delete(key);
    },
  };
}

export async function buildTestApp(overrides: BuildAppOptions = {}): Promise<FastifyInstance> {
  return buildApp({
    env: overrides.env ?? TEST_ENV,
    db: overrides.db ?? { pool: createMockPool() },
    storage: overrides.storage ?? createMockStorage(),
  });
}
