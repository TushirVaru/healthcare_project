import { authSessionDataSchema, envelopeSchema, userProfileSchema } from '@healthcare/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Auth contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.21.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('matches auth success and error envelopes against @healthcare/contracts', async () => {
    const badLogin = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.21.0.10',
      payload: { phone: ctx.workerAPhone, password: 'WrongPassword123' },
    });
    expect(badLogin.statusCode).toBe(401);
    assertValidErrorEnvelope(badLogin.json(), 'AUTH_INVALID_CREDENTIALS');

    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.21.0.11',
      payload: { phone: ctx.workerAPhone, password: ctx.password },
    });
    expect(loginRes.statusCode).toBe(200);
    const session = envelopeSchema(authSessionDataSchema).parse(loginRes.json());

    const meRes = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${session.data.accessToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    envelopeSchema(userProfileSchema).parse(meRes.json());

    const refreshRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      remoteAddress: '10.21.0.12',
      payload: { refreshToken: session.data.refreshToken },
    });
    expect(refreshRes.statusCode).toBe(200);
    const rotated = envelopeSchema(authSessionDataSchema).parse(refreshRes.json());

    const logoutRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${rotated.data.accessToken}` },
      payload: { refreshToken: rotated.data.refreshToken },
    });
    expect(logoutRes.statusCode).toBe(200);
    envelopeSchema(z.object({ success: z.boolean() })).parse(logoutRes.json());
  });
});
