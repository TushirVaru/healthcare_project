import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';

export async function registerSecurity(app: FastifyInstance, config: Env): Promise<void> {
  await app.register(sensible);

  await app.register(helmet, {
    // Allow Swagger UI assets in non-production environments
    contentSecurityPolicy: config.NODE_ENV === 'production' ? undefined : false,
  });

  await app.register(cors, {
    origin: config.CORS_ORIGINS,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });
}
