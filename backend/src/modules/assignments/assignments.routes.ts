import {
  assignmentResultDataSchema,
  assignPatientsRequestSchema,
  envelopeSchema,
  unassignPatientsRequestSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { AssignmentsRepository } from './assignments.repository.js';
import { AssignmentsService } from './assignments.service.js';

export const assignmentsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new AssignmentsService(
    new AssignmentsRepository(app.db),
    new AuditService(app.db),
  );
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.post(
    '/admin/assignments',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Assignments'],
        summary: 'Atomically assign up to 200 patients to an active health worker',
        security: [{ bearerAuth: [] }],
        body: assignPatientsRequestSchema,
        response: {
          200: envelopeSchema(assignmentResultDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.assignPatients(
        request.user.id,
        request.body.patientIds,
        request.body.healthWorkerId,
        {
          ip: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        },
      );
      return ok(data);
    },
  );

  app.post(
    '/admin/assignments/unassign',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Assignments'],
        summary: 'Atomically unassign up to 200 patients',
        security: [{ bearerAuth: [] }],
        body: unassignPatientsRequestSchema,
        response: {
          200: envelopeSchema(assignmentResultDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.unassignPatients(request.user.id, request.body.patientIds, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );
};
