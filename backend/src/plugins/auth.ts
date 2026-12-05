import jwt from '@fastify/jwt';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Env } from '../config/env.js';
import { users } from '../db/schema/index.js';
import type { AccessLevelValue } from '../shared/constants/access-levels.js';
import { appError, forbidden } from '../shared/errors.js';
import '../shared/types.js';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: preHandlerAsyncHookHandler;
    requireAccessLevel: (maxLevel: AccessLevelValue) => preHandlerAsyncHookHandler;
  }
}

const PASSWORD_CHANGE_ALLOWLIST = new Set([
  'GET:/api/v1/auth/me',
  'POST:/api/v1/auth/change-password',
  'POST:/api/v1/auth/logout',
]);

async function verifyAuth(request: FastifyRequest): Promise<void> {
  try {
    await request.jwtVerify();
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
    if (code === 'FST_JWT_AUTHORIZATION_TOKEN_EXPIRED') {
      throw appError('AUTH_TOKEN_EXPIRED');
    }
    throw appError('AUTH_TOKEN_INVALID');
  }

  if (!request.user?.id || typeof request.user?.accessLevel !== 'number') {
    throw appError('AUTH_TOKEN_INVALID', 'Invalid authentication token claims');
  }

  let mustChangePassword = Boolean(request.user.mustChangePassword);

  // Sync active / mustChangePassword state against DB when backed by a real user row
  if (request.server.db) {
    const rows = await request.server.db
      .select({
        id: users.id,
        accessLevel: users.accessLevel,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
      })
      .from(users)
      .where(eq(users.id, request.user.id))
      .limit(1);

    const dbUser = rows[0];
    if (dbUser && typeof dbUser.id === 'string') {
      if (!dbUser.isActive) {
        throw appError('AUTH_TOKEN_INVALID', 'Account is deactivated');
      }
      request.user.accessLevel = dbUser.accessLevel as AccessLevelValue;
      mustChangePassword = dbUser.mustChangePassword;
    } else if (!Array.isArray(rows) || rows.length === 0) {
      throw appError('AUTH_TOKEN_INVALID');
    }
  }

  request.user.mustChangePassword = mustChangePassword;

  if (mustChangePassword) {
    const routeKey = `${request.method}:${request.routeOptions.url ?? ''}`;
    if (!PASSWORD_CHANGE_ALLOWLIST.has(routeKey)) {
      throw appError('AUTH_PASSWORD_CHANGE_REQUIRED');
    }
  }
}

export async function registerAuth(app: FastifyInstance, config: Env): Promise<void> {
  const ttl = config.JWT_ACCESS_TTL.trim().toLowerCase();
  const noExpiry = ttl === 'never' || ttl === 'none';

  await app.register(jwt, {
    secret: config.JWT_ACCESS_SECRET,
    ...(noExpiry
      ? {}
      : {
          sign: {
            expiresIn: config.JWT_ACCESS_TTL,
          },
        }),
    formatUser: (payload) => ({
      id: payload.sub,
      accessLevel: payload.lvl,
      mustChangePassword: payload.mcp,
    }),
  });

  app.decorate('authenticate', async (request: FastifyRequest) => {
    await verifyAuth(request);
  });

  app.decorate('requireAccessLevel', (maxLevel: AccessLevelValue): preHandlerAsyncHookHandler => {
    return async (request: FastifyRequest) => {
      await verifyAuth(request);
      if (request.user.accessLevel > maxLevel) {
        throw forbidden('Insufficient access level');
      }
    };
  });
}
