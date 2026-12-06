import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { accessLevels, refreshTokens, users } from '../../db/schema/index.js';

export interface UserAuthRow {
  id: string;
  accessLevel: number;
  accessTitle: string;
  fullName: string;
  phone: string;
  email: string | null;
  passwordHash: string;
  mustChangePassword: boolean;
  isActive: boolean;
  managerId: string | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface RefreshTokenRow {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBy: string | null;
}

export class AuthRepository {
  constructor(private readonly db: Database) {}

  async findUserByUsername(username: string): Promise<UserAuthRow | null> {
    const rows = await this.db
      .select({
        id: users.id,
        accessLevel: users.accessLevel,
        accessTitle: accessLevels.title,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        passwordHash: users.passwordHash,
        mustChangePassword: users.mustChangePassword,
        isActive: users.isActive,
        managerId: users.managerId,
        failedLoginCount: users.failedLoginCount,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(accessLevels, eq(accessLevels.level, users.accessLevel))
      .where(eq(users.username, username))
      .limit(1);

    return rows[0] ?? null;
  }

  async findUserByPhone(phone: string): Promise<UserAuthRow | null> {
    const rows = await this.db
      .select({
        id: users.id,
        accessLevel: users.accessLevel,
        accessTitle: accessLevels.title,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        passwordHash: users.passwordHash,
        mustChangePassword: users.mustChangePassword,
        isActive: users.isActive,
        managerId: users.managerId,
        failedLoginCount: users.failedLoginCount,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(accessLevels, eq(accessLevels.level, users.accessLevel))
      .where(eq(users.phone, phone))
      .limit(1);

    return rows[0] ?? null;
  }

  async findUserById(userId: string): Promise<UserAuthRow | null> {
    const rows = await this.db
      .select({
        id: users.id,
        accessLevel: users.accessLevel,
        accessTitle: accessLevels.title,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        passwordHash: users.passwordHash,
        mustChangePassword: users.mustChangePassword,
        isActive: users.isActive,
        managerId: users.managerId,
        failedLoginCount: users.failedLoginCount,
        lockedUntil: users.lockedUntil,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(accessLevels, eq(accessLevels.level, users.accessLevel))
      .where(eq(users.id, userId))
      .limit(1);

    return rows[0] ?? null;
  }

  async recordFailedLogin(
    userId: string,
    newFailedCount: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    await this.db
      .update(users)
      .set({
        failedLoginCount: newFailedCount,
        lockedUntil,
      })
      .where(eq(users.id, userId));
  }

  async recordSuccessfulLogin(userId: string, now: Date): Promise<void> {
    await this.db
      .update(users)
      .set({
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: now,
      })
      .where(eq(users.id, userId));
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRow | null> {
    const rows = await this.db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        tokenHash: refreshTokens.tokenHash,
        expiresAt: refreshTokens.expiresAt,
        revokedAt: refreshTokens.revokedAt,
        replacedBy: refreshTokens.replacedBy,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    return rows[0] ?? null;
  }

  async insertRefreshToken(input: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ip: string | null;
  }): Promise<void> {
    await this.db.insert(refreshTokens).values({
      id: input.id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
      ip: input.ip,
    });
  }

  async rotateRefreshToken(input: {
    oldTokenId: string;
    newTokenId: string;
    userId: string;
    newTokenHash: string;
    newExpiresAt: Date;
    userAgent: string | null;
    ip: string | null;
  }): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.insert(refreshTokens).values({
        id: input.newTokenId,
        userId: input.userId,
        tokenHash: input.newTokenHash,
        expiresAt: input.newExpiresAt,
        userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
        ip: input.ip,
      });

      const revoked = await tx
        .update(refreshTokens)
        .set({
          revokedAt: sql`now()`,
          replacedBy: input.newTokenId,
        })
        .where(and(eq(refreshTokens.id, input.oldTokenId), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });

      if (revoked.length === 0) {
        await tx.delete(refreshTokens).where(eq(refreshTokens.id, input.newTokenId));
        return false;
      }

      return true;
    });
  }

  async revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  async updatePasswordAndRevokeTokens(userId: string, passwordHash: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash,
          mustChangePassword: false,
          failedLoginCount: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, userId));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    });
  }
}
