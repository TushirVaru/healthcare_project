import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageAdapter } from '../src/storage/local-storage.js';
import { buildTestApp, TEST_ENV } from './helpers/build-test-app.js';

describe('Backend concurrency & latency stress test', () => {
  let tmpDir: string;
  let storage: LocalStorageAdapter;
  let app: FastifyInstance;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'healthcare-stress-test-'));
    storage = new LocalStorageAdapter({
      rootDir: tmpDir,
      signingSecret: TEST_ENV.STORAGE_SIGNING_SECRET,
      publicApiBase: TEST_ENV.PUBLIC_API_BASE,
    });
    app = await buildTestApp({ storage });
  });

  afterEach(async () => {
    await app.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('handles 100 concurrent /health requests with zero errors', async () => {
    const start = performance.now();
    const responses = await Promise.all(
      Array.from({ length: 100 }, () => app.inject({ method: 'GET', url: '/health' })),
    );
    const elapsedMs = performance.now() - start;

    const okCount = responses.filter((r) => r.statusCode === 200).length;
    const serverErrors = responses.filter((r) => r.statusCode >= 500).length;

    expect(okCount).toBe(100);
    expect(serverErrors).toBe(0);
    expect(elapsedMs).toBeLessThan(5000);
  });

  it('handles 50 concurrent signed uploads and 50 concurrent range downloads', async () => {
    const payload = Buffer.alloc(64 * 1024, 0x41);
    const keys = Array.from(
      { length: 50 },
      (_, idx) => `recordings/2026/12/stress-worker/rec-${idx}.mp4`,
    );

    const uploadUrls = await Promise.all(
      keys.map((key) =>
        storage.createUploadUrl(key, {
          ttlSeconds: 300,
          contentType: 'video/mp4',
          maxBytes: 1024 * 1024,
        }),
      ),
    );

    const uploadStart = performance.now();
    const uploadRes = await Promise.all(
      uploadUrls.map((u) => {
        const pathname = new URL(u.url).pathname;
        return app.inject({
          method: 'PUT',
          url: pathname,
          headers: { 'content-type': 'video/mp4' },
          payload,
        });
      }),
    );
    const uploadMs = performance.now() - uploadStart;

    expect(uploadRes.filter((r) => r.statusCode === 204).length).toBe(50);
    expect(uploadMs).toBeLessThan(5000);

    const downloadUrls = await Promise.all(
      keys.map((key) => storage.createDownloadUrl(key, { ttlSeconds: 300 })),
    );

    const downloadStart = performance.now();
    const downloadRes = await Promise.all(
      downloadUrls.map((u) => {
        const pathname = new URL(u.url).pathname;
        return app.inject({
          method: 'GET',
          url: pathname,
          headers: { range: 'bytes=0-1023' },
        });
      }),
    );
    const downloadMs = performance.now() - downloadStart;

    expect(downloadRes.filter((r) => r.statusCode === 206).length).toBe(50);
    for (const r of downloadRes) {
      expect(r.rawPayload.byteLength).toBe(1024);
      expect(r.headers['accept-ranges']).toBe('bytes');
      expect(r.headers['cross-origin-resource-policy']).toBe('cross-origin');
    }
    expect(downloadMs).toBeLessThan(5000);
  });
});
