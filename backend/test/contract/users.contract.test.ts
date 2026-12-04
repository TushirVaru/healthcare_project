import {
  createWorkerDataSchema,
  envelopeSchema,
  listEnvelopeSchema,
  workerSummarySchema,
} from '@healthcare/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Users (admin workers) contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.22.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates worker CRUD & status responses and admin-only error envelopes', async () => {
    const forbiddenRes = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(forbiddenRes.statusCode).toBe(403);
    assertValidErrorEnvelope(forbiddenRes.json(), 'FORBIDDEN');

    const listRes = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    listEnvelopeSchema(workerSummarySchema).parse(listRes.json());

    const newPhone = `+91953${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const createRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { fullName: 'Sunita Contract', phone: newPhone },
    });
    expect(createRes.statusCode).toBe(201);
    const created = envelopeSchema(createWorkerDataSchema).parse(createRes.json());

    const dupRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { fullName: 'Duplicate', phone: newPhone },
    });
    expect(dupRes.statusCode).toBe(409);
    assertValidErrorEnvelope(dupRes.json(), 'CONFLICT');

    const detailRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/admin/workers/${created.data.worker.id}`,
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(detailRes.statusCode).toBe(200);
    envelopeSchema(workerSummarySchema).parse(detailRes.json());

    const patchRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/workers/${created.data.worker.id}/status`,
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { status: 'inactive' },
    });
    expect(patchRes.statusCode).toBe(200);
    envelopeSchema(workerSummarySchema).parse(patchRes.json());
  });
});
