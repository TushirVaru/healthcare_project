import { assignmentResultDataSchema, envelopeSchema } from '@healthcare/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Assignments contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.24.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates POST /admin/assignments and POST /admin/assignments/unassign + error envelopes', async () => {
    const emptyUnassign = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments/unassign',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { patientIds: [] },
    });
    expect(emptyUnassign.statusCode).toBe(400);
    assertValidErrorEnvelope(emptyUnassign.json(), 'VALIDATION_ERROR');

    // Old DELETE route was removed per API §5.8
    const oldDelete = await ctx.app.inject({
      method: 'DELETE',
      url: '/api/v1/admin/assignments',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { patientIds: [ctx.patient2Id] },
    });
    expect(oldDelete.statusCode).toBe(404);
    assertValidErrorEnvelope(oldDelete.json(), 'NOT_FOUND');

    const wrongRole = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { patientIds: [ctx.patient2Id], healthWorkerId: ctx.adminId },
    });
    expect(wrongRole.statusCode).toBe(422);
    assertValidErrorEnvelope(wrongRole.json(), 'INVALID_ASSIGNEE_ROLE');

    const assignRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { patientIds: [ctx.patient2Id], healthWorkerId: ctx.workerBId },
    });
    expect(assignRes.statusCode).toBe(200);
    const assigned = envelopeSchema(assignmentResultDataSchema).parse(assignRes.json());
    expect(assigned.data.updatedCount).toBe(1);

    const unassignRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments/unassign',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
      payload: { patientIds: [ctx.patient2Id] },
    });
    expect(unassignRes.statusCode).toBe(200);
    const unassigned = envelopeSchema(assignmentResultDataSchema).parse(unassignRes.json());
    expect(unassigned.data.patients[0]?.assignedWorkerId).toBeNull();
  });
});
