import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { AccessLevel } from '../src/shared/constants/access-levels.js';
import { validateStorageKey } from '../src/storage/key-validation.js';
import { signStorageToken, verifyStorageToken } from '../src/storage/signing.js';
import {
  buildTestApp,
  createMockPool,
  createMockStorage,
  TEST_ENV,
} from './helpers/build-test-app.js';

describe('Health, error handling, and auth scaffolding', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('GET /health returns 200 and status ok', async () => {
    app = await buildTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-request-id']).toBeDefined();
    const body = response.json();
    expect(body).toMatchObject({
      status: 'ok',
      version: expect.any(String),
      uptime: expect.any(Number),
    });
  });

  it('echoes incoming x-request-id header', async () => {
    app = await buildTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/health',
      headers: {
        'x-request-id': 'req-custom-123',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-request-id']).toBe('req-custom-123');
  });

  it('GET /health/ready returns 200 when database and storage pass', async () => {
    app = await buildTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      checks: {
        database: { status: 'ok' },
        storage: { status: 'ok' },
      },
    });
  });

  it('GET /health/ready returns 503 with failing check when database is down', async () => {
    app = await buildTestApp({
      db: { pool: createMockPool(true) },
      storage: createMockStorage(false),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      status: 'degraded',
      checks: {
        database: { status: 'error', error: 'Database connection refused' },
        storage: { status: 'ok' },
      },
    });
  });

  it('returns 404 in standard error shape with requestId for unknown routes', async () => {
    app = await buildTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
      headers: {
        'x-request-id': 'missing-route-req',
      },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
        details: [],
        requestId: 'missing-route-req',
      },
    });
  });

  it('enforces requireAccessLevel(20) for missing token (401), lvl 40 (403), and lvl 20 (200)', async () => {
    app = await buildTestApp();

    app.get(
      '/test-admin-only',
      { preHandler: [app.requireAccessLevel(AccessLevel.ADMINISTRATOR)] },
      async (request) => ({ user: request.user }),
    );

    const noTokenRes = await app.inject({
      method: 'GET',
      url: '/test-admin-only',
    });
    expect(noTokenRes.statusCode).toBe(401);
    expect(noTokenRes.json().error.code).toBe('AUTH_TOKEN_INVALID');
    expect(noTokenRes.json().error.requestId).toBeDefined();

    const workerToken = app.jwt.sign({
      sub: '01950000-0000-7000-8000-000000000001',
      lvl: AccessLevel.HEALTH_WORKER,
    });
    const workerRes = await app.inject({
      method: 'GET',
      url: '/test-admin-only',
      headers: {
        authorization: `Bearer ${workerToken}`,
      },
    });
    expect(workerRes.statusCode).toBe(403);
    expect(workerRes.json().error.code).toBe('FORBIDDEN');

    const adminToken = app.jwt.sign({
      sub: '01950000-0000-7000-8000-000000000002',
      lvl: AccessLevel.ADMINISTRATOR,
    });
    const adminRes = await app.inject({
      method: 'GET',
      url: '/test-admin-only',
      headers: {
        authorization: `Bearer ${adminToken}`,
      },
    });
    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.json()).toEqual({
      user: {
        id: '01950000-0000-7000-8000-000000000002',
        accessLevel: AccessLevel.ADMINISTRATOR,
        mustChangePassword: false,
      },
    });
  });

  it('validates storage keys and signs/verifies storage tokens safely', () => {
    expect(validateStorageKey('recordings/2026/12/worker-1/rec-1.m4a')).toBe(
      'recordings/2026/12/worker-1/rec-1.m4a',
    );
    expect(() => validateStorageKey('/etc/passwd')).toThrow();
    expect(() => validateStorageKey('recordings/../secret.txt')).toThrow();
    expect(() => validateStorageKey('recordings\\file.m4a')).toThrow();
    expect(() => validateStorageKey('recordings//file.m4a')).toThrow();

    const token = signStorageToken(
      {
        key: 'recordings/2026/12/worker-1/rec-1.m4a',
        op: 'put',
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      TEST_ENV.STORAGE_SIGNING_SECRET,
    );

    const verified = verifyStorageToken(token, TEST_ENV.STORAGE_SIGNING_SECRET, 'put');
    expect(verified.key).toBe('recordings/2026/12/worker-1/rec-1.m4a');
    expect(() => verifyStorageToken(token, TEST_ENV.STORAGE_SIGNING_SECRET, 'get')).toThrow();
    expect(() => verifyStorageToken(`${token}tamper`, TEST_ENV.STORAGE_SIGNING_SECRET)).toThrow();
  });

  it('never leaks DB messages or stack traces on unhandled 500 errors', async () => {
    app = await buildTestApp();
    app.get('/boom', async () => {
      throw new Error('SELECT * FROM users WHERE password_hash = secret_leak');
    });

    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).toBe('An unexpected internal error occurred.');
    expect(JSON.stringify(body)).not.toContain('password_hash');
    expect(JSON.stringify(body)).not.toContain('secret_leak');
    expect(body.error.stack).toBeUndefined();
  });
});
