import {
  envelopeSchema,
  listEnvelopeSchema,
  patientFiltersDataSchema,
  patientLogSchema,
  patientSchema,
} from '@healthcare/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Patients contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.23.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates patient lists, filters, detail, logs, and ownership errors', async () => {
    const adminList = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/patients?locality=Koramangala',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(adminList.statusCode).toBe(200);
    listEnvelopeSchema(patientSchema).parse(adminList.json());

    const filtersRes = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/patients/filters',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(filtersRes.statusCode).toBe(200);
    envelopeSchema(patientFiltersDataSchema).parse(filtersRes.json());

    const myList = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me/patients',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(myList.statusCode).toBe(200);
    listEnvelopeSchema(patientSchema).parse(myList.json());

    const ownPatient = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/patients/${ctx.patient1Id}`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(ownPatient.statusCode).toBe(200);
    envelopeSchema(patientSchema).parse(ownPatient.json());

    const ownLogs = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/patients/${ctx.patient1Id}/logs`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(ownLogs.statusCode).toBe(200);
    listEnvelopeSchema(patientLogSchema).parse(ownLogs.json());

    const denied = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/patients/${ctx.patient1Id}`,
      headers: { authorization: `Bearer ${ctx.workerBToken}` },
    });
    expect(denied.statusCode).toBe(403);
    assertValidErrorEnvelope(denied.json(), 'PATIENT_NOT_ASSIGNED');

    const missing = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/patients/01950000-0000-7000-8999-999999999999',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(missing.statusCode).toBe(404);
    assertValidErrorEnvelope(missing.json(), 'NOT_FOUND');
  });
});
