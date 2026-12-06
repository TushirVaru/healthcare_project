import argon2 from 'argon2';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import type { AuthRepository, RefreshTokenRow, UserAuthRow } from './auth.repository.js';
import type { AuditService } from '../audit/audit.service.js';
import { AppError } from '../../shared/errors.js';

function makeUser(overrides: Partial<UserAuthRow> = {}): UserAuthRow {
  return {
    id: '01950000-0000-7000-8000-000000000001',
    accessLevel: 40,
    accessTitle: 'Health Worker',
    fullName: 'Asha Devi',
    phone: '+919900000011',
    email: null,
    passwordHash: '',
    mustChangePassword: false,
    isActive: true,
    managerId: null,
    failedLoginCount: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

describe('AuthService unit tests', () => {
  it('locks account after 5 failed password attempts with AUTH_ACCOUNT_LOCKED', async () => {
    const hash = await argon2.hash('correct-password-123', { type: argon2.argon2id });
    const user = makeUser({ passwordHash: hash, failedLoginCount: 4 });

    const repo: Partial<AuthRepository> = {
      findUserByUsername: vi.fn().mockResolvedValue(user),
      findUserByPhone: vi.fn().mockResolvedValue(user),
      recordFailedLogin: vi.fn().mockResolvedValue(undefined),
    };
    const audit: Partial<AuditService> = {
      log: vi.fn().mockResolvedValue(undefined),
    };

    const service = new AuthService(repo as AuthRepository, audit as AuditService, {
      jwtAccessTtl: '15m',
      refreshTokenTtlDays: 30,
      signJwt: () => 'jwt-token',
    });

    await expect(
      service.login(
        { username: 'admin', password: 'wrong-password' },
        { ip: '127.0.0.1', userAgent: 'vitest' },
      ),
    ).rejects.toMatchObject({ code: 'AUTH_ACCOUNT_LOCKED', statusCode: 423 });

    expect(repo.recordFailedLogin).toHaveBeenCalledWith(user.id, 5, expect.any(Date));
  });

  it('revokes all user refresh tokens and throws AUTH_TOKEN_REUSED when a revoked token is replayed', async () => {
    const tokenRow: RefreshTokenRow = {
      id: '01950000-0000-7000-8000-000000000900',
      userId: '01950000-0000-7000-8000-000000000001',
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      replacedBy: '01950000-0000-7000-8000-000000000901',
    };

    const repo: Partial<AuthRepository> = {
      findRefreshTokenByHash: vi.fn().mockResolvedValue(tokenRow),
      revokeAllUserRefreshTokens: vi.fn().mockResolvedValue(undefined),
    };
    const audit: Partial<AuditService> = {
      log: vi.fn().mockResolvedValue(undefined),
    };

    const service = new AuthService(repo as AuthRepository, audit as AuditService, {
      jwtAccessTtl: '15m',
      refreshTokenTtlDays: 30,
      signJwt: () => 'jwt-token',
    });

    await expect(
      service.refresh('replayed-token', { ip: '127.0.0.1', userAgent: 'vitest' }),
    ).rejects.toThrow(AppError);

    expect(repo.revokeAllUserRefreshTokens).toHaveBeenCalledWith(tokenRow.userId);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.refresh.reused', actorUserId: tokenRow.userId }),
    );
  });
});
