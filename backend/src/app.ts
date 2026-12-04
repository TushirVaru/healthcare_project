import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { env as defaultEnv, type Env } from './config/env.js';
import { assignmentsRoutes } from './modules/assignments/assignments.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { mapsRoutes } from './modules/maps/maps.routes.js';
import { patientLogsRoutes } from './modules/patient-logs/patient-logs.routes.js';
import { patientRequestsRoutes } from './modules/patient-requests/patient-requests.routes.js';
import { patientsRoutes } from './modules/patients/patients.routes.js';
import { recordingsRoutes } from './modules/recordings/recordings.routes.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { storageRoutes } from './modules/storage/storage.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { registerAuth } from './plugins/auth.js';
import { registerDb, type DbOverride } from './plugins/db.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerSecurity } from './plugins/security.js';
import { registerStorage } from './plugins/storage.js';
import { registerSwagger } from './plugins/swagger.js';
import type { StorageAdapter } from './storage/adapter.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { version?: string };
const APP_VERSION = pkg.version ?? '1.0.0';

export interface BuildAppOptions {
  env?: Env;
  db?: DbOverride;
  storage?: StorageAdapter;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.env ?? defaultEnv;
  const isDev = config.NODE_ENV === 'development';

  const app = Fastify({
    routerOptions: {
      maxParamLength: 1024,
    },
    logger: {
      level: config.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          '*.password',
          '*.passwordHash',
          '*.currentPassword',
          '*.newPassword',
          '*.temporaryPassword',
          'req.body',
        ],
        censor: '[REDACTED]',
      },
      ...(isDev
        ? {
            transport: {
              target: 'pino-pretty',
              options: {
                translateTime: 'SYS:standard',
                ignore: 'pid,hostname',
              },
            },
          }
        : {}),
    },
    requestIdHeader: 'x-request-id',
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      if (typeof incoming === 'string' && incoming.trim().length > 0) {
        return incoming.trim();
      }
      return crypto.randomUUID();
    },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  registerErrorHandler(app);
  await registerSecurity(app, config);
  await registerSwagger(app, config, APP_VERSION);
  registerDb(app, config, options.db);
  await registerStorage(app, config, options.storage);
  await registerAuth(app, config);

  await app.register(healthRoutes, { version: APP_VERSION });

  await app.register(authRoutes, {
    prefix: '/api/v1/auth',
    jwtAccessTtl: config.JWT_ACCESS_TTL,
    refreshTokenTtlDays: config.REFRESH_TOKEN_TTL_DAYS,
  });

  await app.register(usersRoutes, { prefix: '/api/v1' });
  await app.register(patientsRoutes, { prefix: '/api/v1' });
  await app.register(patientRequestsRoutes, { prefix: '/api/v1' });
  await app.register(assignmentsRoutes, { prefix: '/api/v1' });
  await app.register(patientLogsRoutes, { prefix: '/api/v1' });
  await app.register(recordingsRoutes, { prefix: '/api/v1/recordings' });
  await app.register(mapsRoutes, { prefix: '/api/v1' });
  await app.register(reportsRoutes, { prefix: '/api/v1' });

  await app.register(storageRoutes, {
    prefix: '/api/v1/storage',
    signingSecret: config.STORAGE_SIGNING_SECRET,
  });

  return app;
}
