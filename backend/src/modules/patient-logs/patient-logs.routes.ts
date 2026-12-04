import {
  adminLogListQuerySchema,
  createPatientLogRequestSchema,
  envelopeSchema,
  listEnvelopeSchema,
  patientLogSchema,
  uuidSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok, okList } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { PatientLogsRepository } from './patient-logs.repository.js';
import { PatientLogsService } from './patient-logs.service.js';

const logParamsSchema = z.object({
  logId: uuidSchema,
});

export const patientLogsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new PatientLogsService(
    new PatientLogsRepository(app.db),
    new AuditService(app.db),
  );
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.post(
    '/patient-logs',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patient Logs'],
        summary: 'Create a patient checkup log (idempotent on client-generated UUID)',
        security: [{ bearerAuth: [] }],
        body: createPatientLogRequestSchema,
        response: {
          200: envelopeSchema(patientLogSchema),
          201: envelopeSchema(patientLogSchema),
        },
      },
    },
    async (request, reply) => {
      const res = await service.createOrGetIdempotent(request.user, request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return reply.status(res.created ? 201 : 200).send(ok(res.log));
    },
  );

  app.get(
    '/patient-logs/:logId',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patient Logs'],
        summary: 'Get a single checkup log with recording status',
        security: [{ bearerAuth: [] }],
        params: logParamsSchema,
        response: {
          200: envelopeSchema(patientLogSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getLogById(request.params.logId, request.user, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.get(
    '/admin/logs',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patient Logs'],
        summary: 'Search and filter all patient checkup logs (Admin)',
        security: [{ bearerAuth: [] }],
        querystring: adminLogListQuerySchema,
        response: {
          200: listEnvelopeSchema(patientLogSchema),
        },
      },
    },
    async (request) => {
      const res = await service.listAdminLogs(request.query);
      return okList(res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
    },
  );
};
