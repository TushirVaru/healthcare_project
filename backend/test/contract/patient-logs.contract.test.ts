import {
  envelopeSchema,
  listEnvelopeSchema,
  LocationStatus,
  patientLogSchema,
} from '@healthcare/contracts';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Patient logs contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.25.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates create (201), idempotent replay (200), vitals nulls, detail, admin list, and error envelopes', async () => {
    const logId = uuidv7();
    const payload = {
      id: logId,
      patientId: ctx.patient1Id,
      clientCreatedAt: '2026-12-03T08:30:00.000Z',
      isUrgent: false,
      followUpRequired: false,
      location: {
        latitude: 12.9352,
        longitude: 77.6245,
        accuracyM: 12,
        capturedAt: '2026-12-03T08:30:00.000Z',
        status: LocationStatus.OK,
        isMocked: false,
      },
    };

    const createRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload,
    });
    expect(createRes.statusCode).toBe(201);
    const created = envelopeSchema(patientLogSchema).parse(createRes.json());
    expect(created.data.spo2Percent).toBeNull();
    expect(created.data.bpSystolicMmHg).toBeNull();
    expect(created.data.bpDiastolicMmHg).toBeNull();
    expect(created.data.heartRateBpm).toBeNull();
    expect(created.data.bloodGlucoseMmolL).toBeNull();
    expect(created.data.notes).toBeNull();

    const replayRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload,
    });
    expect(replayRes.statusCode).toBe(200);
    envelopeSchema(patientLogSchema).parse(replayRes.json());

    const detailRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/patient-logs/${logId}`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(detailRes.statusCode).toBe(200);
    envelopeSchema(patientLogSchema).parse(detailRes.json());

    const adminList = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/logs',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(adminList.statusCode).toBe(200);
    listEnvelopeSchema(patientLogSchema).parse(adminList.json());

    const conflictRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { ...payload, patientId: ctx.patient2Id },
    });
    expect(conflictRes.statusCode).toBe(409);
    assertValidErrorEnvelope(conflictRes.json(), 'LOG_ALREADY_EXISTS');
  });
});
