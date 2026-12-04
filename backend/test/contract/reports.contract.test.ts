import {
  adminSummaryDataSchema,
  envelopeSchema,
  patientReportDataSchema,
  workerLeaderboardRowSchema,
  workerStatsDataSchema,
} from '@healthcare/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Reports contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.28.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates worker stats, admin summary, worker leaderboard, and patient report against @healthcare/contracts', async () => {
    const meStats = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me/stats',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(meStats.statusCode).toBe(200);
    envelopeSchema(workerStatsDataSchema).parse(meStats.json());

    const summary = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/summary',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(summary.statusCode).toBe(200);
    envelopeSchema(adminSummaryDataSchema).parse(summary.json());

    const leaderboard = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/workers',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(leaderboard.statusCode).toBe(200);
    envelopeSchema(z.array(workerLeaderboardRowSchema)).parse(leaderboard.json());

    const patientReport = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/admin/reports/patients/${ctx.patient1Id}`,
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(patientReport.statusCode).toBe(200);
    envelopeSchema(patientReportDataSchema).parse(patientReport.json());

    const missing = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/patients/01950000-0000-7000-8999-999999999999',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(missing.statusCode).toBe(404);
    assertValidErrorEnvelope(missing.json(), 'NOT_FOUND');
  });
});
