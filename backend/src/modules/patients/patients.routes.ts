import {
  adminPatientListQuerySchema,
  envelopeSchema,
  listEnvelopeSchema,
  mePatientListQuerySchema,
  patientFiltersDataSchema,
  patientLogSchema,
  patientLogsQuerySchema,
  patientSchema,
  uuidSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok, okList } from '../../shared/http/envelope.js';
import { PatientsRepository } from './patients.repository.js';
import { PatientsService } from './patients.service.js';

const patientParamsSchema = z.object({
  patientId: uuidSchema,
});

export const patientsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new PatientsService(new PatientsRepository(app.db));
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.get(
    '/admin/patients',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patients'],
        summary: 'Filter and search all patients (Admin)',
        security: [{ bearerAuth: [] }],
        querystring: adminPatientListQuerySchema,
        response: {
          200: listEnvelopeSchema(patientSchema),
        },
      },
    },
    async (request) => {
      const res = await service.listAdminPatients(request.query);
      return okList(res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
    },
  );

  app.get(
    '/admin/patients/filters',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patients'],
        summary: 'List distinct localities, cities, and postal codes for filter dropdowns',
        security: [{ bearerAuth: [] }],
        response: {
          200: envelopeSchema(patientFiltersDataSchema),
        },
      },
    },
    async () => {
      const data = await service.getFilterFacets();
      return ok(data);
    },
  );

  app.get(
    '/me/patients',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patients'],
        summary: 'List patients assigned to the authenticated health worker',
        security: [{ bearerAuth: [] }],
        querystring: mePatientListQuerySchema,
        response: {
          200: listEnvelopeSchema(patientSchema),
        },
      },
    },
    async (request) => {
      const res = await service.listMyPatients(request.user.id, request.query);
      return okList(res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
    },
  );

  app.get(
    '/patients/:patientId',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patients'],
        summary: 'Get a single patient (admin: any, worker: assigned only)',
        security: [{ bearerAuth: [] }],
        params: patientParamsSchema,
        response: {
          200: envelopeSchema(patientSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getPatient(request.params.patientId, request.user);
      return ok(data);
    },
  );

  app.get(
    '/patients/:patientId/logs',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patients'],
        summary: 'List checkup logs for a patient (admin: any, worker: assigned only)',
        security: [{ bearerAuth: [] }],
        params: patientParamsSchema,
        querystring: patientLogsQuerySchema,
        response: {
          200: listEnvelopeSchema(patientLogSchema),
        },
      },
    },
    async (request) => {
      const res = await service.getPatientLogs(
        request.params.patientId,
        request.user,
        request.query,
      );
      return okList(res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
    },
  );
};
