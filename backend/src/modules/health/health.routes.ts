import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const checkStatusSchema = z.object({
  status: z.enum(['ok', 'error']),
  error: z.string().optional(),
});

const livenessResponseSchema = z.object({
  status: z.literal('ok'),
  uptime: z.number(),
  version: z.string(),
});

const readinessResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({
    database: checkStatusSchema,
    storage: checkStatusSchema,
  }),
});

export interface HealthRoutesOptions {
  version: string;
}

export const healthRoutes: FastifyPluginAsyncZod<HealthRoutesOptions> = async (app, opts) => {
  app.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'Liveness check',
        response: {
          200: livenessResponseSchema,
        },
      },
    },
    async () => {
      return {
        status: 'ok' as const,
        uptime: process.uptime(),
        version: opts.version,
      };
    },
  );

  app.get(
    '/health/ready',
    {
      schema: {
        tags: ['System'],
        summary: 'Readiness check (database and storage)',
        response: {
          200: readinessResponseSchema,
          503: readinessResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const [dbResult, storageResult] = await Promise.allSettled([
        app.dbPool.query('SELECT 1'),
        app.storage.ping(),
      ]);

      const database =
        dbResult.status === 'fulfilled'
          ? { status: 'ok' as const }
          : {
              status: 'error' as const,
              error:
                dbResult.reason instanceof Error
                  ? dbResult.reason.message
                  : 'Database check failed',
            };

      const storage =
        storageResult.status === 'fulfilled'
          ? { status: 'ok' as const }
          : {
              status: 'error' as const,
              error:
                storageResult.reason instanceof Error
                  ? storageResult.reason.message
                  : 'Storage check failed',
            };

      const allHealthy = database.status === 'ok' && storage.status === 'ok';
      const statusCode = allHealthy ? 200 : 503;

      return reply.status(statusCode).send({
        status: allHealthy ? 'ok' : 'degraded',
        checks: {
          database,
          storage,
        },
      });
    },
  );
};
