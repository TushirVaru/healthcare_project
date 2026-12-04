import {
  adminSummaryDataSchema,
  dateRangeQuerySchema,
  envelopeSchema,
  patientReportDataSchema,
  uuidSchema,
  workerLeaderboardRowSchema,
  workerStatsDataSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { ReportsRepository } from './reports.repository.js';
import { ReportsService } from './reports.service.js';

const patientParamsSchema = z.object({
  patientId: uuidSchema,
});

export const reportsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new ReportsService(new ReportsRepository(app.db), new AuditService(app.db));
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.get(
    '/me/stats',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Reports'],
        summary: 'Get checkup statistics for the authenticated health worker',
        security: [{ bearerAuth: [] }],
        querystring: dateRangeQuerySchema,
        response: {
          200: envelopeSchema(workerStatsDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getMyStats(request.user.id, request.query);
      return ok(data);
    },
  );

  app.get(
    '/admin/reports/summary',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Reports'],
        summary: 'Get system-wide summary analytics (Admin)',
        security: [{ bearerAuth: [] }],
        querystring: dateRangeQuerySchema,
        response: {
          200: envelopeSchema(adminSummaryDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getAdminSummary(request.query);
      return ok(data);
    },
  );

  app.get(
    '/admin/reports/workers',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Reports'],
        summary: 'Get per-worker breakdown leaderboard (Admin)',
        security: [{ bearerAuth: [] }],
        querystring: dateRangeQuerySchema,
        response: {
          200: envelopeSchema(z.array(workerLeaderboardRowSchema)),
        },
      },
    },
    async (request) => {
      const data = await service.getWorkerLeaderboard(request.query);
      return ok(data);
    },
  );

  app.get(
    '/admin/reports/patients/:patientId',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Reports'],
        summary: 'Get a patient checkup history report (Admin)',
        security: [{ bearerAuth: [] }],
        params: patientParamsSchema,
        querystring: dateRangeQuerySchema,
        response: {
          200: envelopeSchema(patientReportDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getPatientReport(request.params.patientId, request.query, {
        userId: request.user.id,
        meta: {
          ip: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        },
      });
      return ok(data);
    },
  );
};
