import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildTestApp } from '../helpers/build-test-app.js';

const healthSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
  uptime: z.number(),
});

const readySchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({
    database: z.object({ status: z.enum(['ok', 'error']), error: z.string().optional() }),
    storage: z.object({ status: z.enum(['ok', 'error']), error: z.string().optional() }),
  }),
});

describe('Health contract tests', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('keeps /health and /health/ready outside the { data } envelope per API §9', async () => {
    app = await buildTestApp();

    const hRes = await app.inject({ method: 'GET', url: '/health' });
    expect(hRes.statusCode).toBe(200);
    const hBody = hRes.json();
    expect(hBody.data).toBeUndefined();
    healthSchema.parse(hBody);

    const rRes = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(rRes.statusCode).toBe(200);
    const rBody = rRes.json();
    expect(rBody.data).toBeUndefined();
    readySchema.parse(rBody);
  });
});
