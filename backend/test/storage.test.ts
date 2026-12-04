import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveKeyWithinRoot, validateStorageKey } from '../src/storage/key-validation.js';
import { LocalStorageAdapter } from '../src/storage/local-storage.js';
import { sign, verify } from '../src/storage/signing.js';
import { buildTestApp, TEST_ENV } from './helpers/build-test-app.js';

describe('Local storage adapter and signed routes', () => {
  let tmpDir: string;
  let storage: LocalStorageAdapter;
  let app: FastifyInstance | undefined;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'healthcare-storage-test-'));
    storage = new LocalStorageAdapter({
      rootDir: tmpDir,
      signingSecret: TEST_ENV.STORAGE_SIGNING_SECRET,
      publicApiBase: TEST_ENV.PUBLIC_API_BASE,
    });
  });

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('performs write -> read -> head -> delete round trip', async () => {
    const key = 'recordings/2026/12/worker-1/rec-1.m4a';
    const payload = Buffer.from('mock-aac-audio-bytes', 'utf8');
    const expectedHash = crypto.createHash('sha256').update(payload).digest('hex');

    const writeRes = await storage.writeObject(key, payload);
    expect(writeRes).toEqual({ sizeBytes: payload.byteLength, sha256: expectedHash });

    const head = await storage.headObject(key);
    expect(head).toEqual({ sizeBytes: payload.byteLength, sha256: expectedHash });

    const read = await storage.readObject(key);
    const chunks: Buffer[] = [];
    for await (const chunk of read.stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
    }
    expect(Buffer.concat(chunks).equals(payload)).toBe(true);

    await storage.deleteObject(key);
    expect(await storage.headObject(key)).toBeNull();
    await expect(storage.readObject(key)).rejects.toThrow();
  });

  it('supports signed upload and download through app.inject()', async () => {
    app = await buildTestApp({ storage });

    const key = 'recordings/2026/12/worker-1/rec-inject.m4a';
    const audioBytes = Buffer.from('fake-m4a-payload', 'utf8');

    const uploadSigned = await storage.createUploadUrl(key, { ttlSeconds: 300 });
    const uploadPath = new URL(uploadSigned.url).pathname;

    const putRes = await app.inject({
      method: 'PUT',
      url: uploadPath,
      headers: {
        'content-type': 'audio/mp4',
      },
      payload: audioBytes,
    });
    expect(putRes.statusCode).toBe(204);

    const downloadSigned = await storage.createDownloadUrl(key, { ttlSeconds: 300 });
    const downloadPath = new URL(downloadSigned.url).pathname;

    const getRes = await app.inject({
      method: 'GET',
      url: downloadPath,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.headers['content-type']).toBe('audio/mp4');
    expect(getRes.headers['cache-control']).toBe('no-store');
    expect(getRes.headers['content-disposition']).toBe('inline');
    expect(getRes.rawPayload.equals(audioBytes)).toBe(true);
  });

  it('rejects a token with a tampered payload (403)', async () => {
    app = await buildTestApp({ storage });

    const signed = await storage.createDownloadUrl('recordings/2026/12/worker-1/a.m4a', {
      ttlSeconds: 300,
    });
    const token = new URL(signed.url).pathname.split('/').pop()!;
    const [, sig] = token.split('.');
    const alteredPayload = Buffer.from(
      JSON.stringify({
        key: 'recordings/2026/12/worker-1/other.m4a',
        op: 'get',
        exp: Math.floor(Date.now() / 1000) + 300,
      }),
      'utf8',
    ).toString('base64url');

    const tamperedToken = `${alteredPayload}.${sig}`;
    expect(() => verify(tamperedToken, TEST_ENV.STORAGE_SIGNING_SECRET, 'get')).toThrow();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/download/${tamperedToken}`,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('rejects an expired token (403)', async () => {
    app = await buildTestApp({ storage });

    const expiredToken = sign(
      {
        key: 'recordings/2026/12/worker-1/expired.m4a',
        op: 'get',
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      TEST_ENV.STORAGE_SIGNING_SECRET,
    );

    expect(() => verify(expiredToken, TEST_ENV.STORAGE_SIGNING_SECRET, 'get')).toThrow();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/storage/download/${expiredToken}`,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('returns 404 when downloading a missing object with a valid token', async () => {
    app = await buildTestApp({ storage });

    const signed = await storage.createDownloadUrl('recordings/2026/12/worker-1/missing.m4a', {
      ttlSeconds: 300,
    });
    const res = await app.inject({
      method: 'GET',
      url: new URL(signed.url).pathname,
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('rejects traversal, absolute paths, backslashes, and unsafe segments', () => {
    expect(() => validateStorageKey('../etc/x')).toThrow();
    expect(() => validateStorageKey('recordings/../etc/passwd')).toThrow();
    expect(() => validateStorageKey('/etc/passwd')).toThrow();
    expect(() => validateStorageKey('C:\\windows\\system32')).toThrow();
    expect(() => validateStorageKey('recordings\\file.m4a')).toThrow();
    expect(() => validateStorageKey('recordings//file.m4a')).toThrow();
    expect(() => validateStorageKey('recordings/file\0.m4a')).toThrow();
    expect(() => resolveKeyWithinRoot(tmpDir, '../outside.txt')).toThrow();
  });
});
