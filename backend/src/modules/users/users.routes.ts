import {
  createWorkerDataSchema,
  createWorkerRequestSchema,
  envelopeSchema,
  listEnvelopeSchema,
  updateWorkerStatusRequestSchema,
  uuidSchema,
  workerListQuerySchema,
  workerSummarySchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok, okList } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

const workerParamsSchema = z.object({
  workerId: uuidSchema,
});

export const usersRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new UsersService(new UsersRepository(app.db), new AuditService(app.db));
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.get(
    '/admin/workers',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Workers'],
        summary: 'List health workers with assignment and log counts',
        security: [{ bearerAuth: [] }],
        querystring: workerListQuerySchema,
        response: {
          200: listEnvelopeSchema(workerSummarySchema),
        },
      },
    },
    async (request) => {
      const result = await service.listWorkers(request.query);
      return okList(result.items, {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
      });
    },
  );

  app.post(
    '/admin/workers',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Workers'],
        summary: 'Create a new health worker account',
        security: [{ bearerAuth: [] }],
        body: createWorkerRequestSchema,
        response: {
          201: envelopeSchema(createWorkerDataSchema),
        },
      },
    },
    async (request, reply) => {
      const data = await service.createWorker(request.user.id, request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return reply.status(201).send(ok(data));
    },
  );

  app.get(
    '/admin/workers/:workerId',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Workers'],
        summary: 'Get a single health worker summary',
        security: [{ bearerAuth: [] }],
        params: workerParamsSchema,
        response: {
          200: envelopeSchema(workerSummarySchema),
        },
      },
    },
    async (request) => {
      const data = await service.getWorker(request.params.workerId);
      return ok(data);
    },
  );

  app.patch(
    '/admin/workers/:workerId/status',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Admin Workers'],
        summary: 'Activate or deactivate a health worker',
        security: [{ bearerAuth: [] }],
        params: workerParamsSchema,
        body: updateWorkerStatusRequestSchema,
        response: {
          200: envelopeSchema(workerSummarySchema),
        },
      },
    },
    async (request) => {
      const data = await service.updateWorkerStatus(
        request.user.id,
        request.params.workerId,
        request.body.status,
        {
          ip: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        },
      );
      return ok(data);
    },
  );
};
