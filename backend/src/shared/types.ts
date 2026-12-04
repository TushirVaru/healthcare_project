import type { AccessLevelValue } from './constants/access-levels.js';

export interface JwtPayload {
  sub: string;
  lvl: AccessLevelValue;
  mcp?: boolean;
}

export interface AuthUser {
  id: string;
  accessLevel: AccessLevelValue;
  mustChangePassword?: boolean;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload;
    user: AuthUser;
  }
}
