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
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin:
      config.NODE_ENV === 'production'
        ? config.CORS_ORIGINS
        : (origin, cb) => {
            if (
              !origin ||
              config.CORS_ORIGINS.includes('*') ||
              config.CORS_ORIGINS.includes(origin) ||
              /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
            ) {
              cb(null, true);
            } else {
              cb(null, false);
            }
          },
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });
}
