import crypto from 'node:crypto';
import type { AuthSessionData, UserProfile } from '@healthcare/contracts';
import argon2 from 'argon2';
import { v7 as uuidv7 } from 'uuid';
import type { AccessLevelValue } from '../../shared/constants/access-levels.js';
import { appError, forbidden } from '../../shared/errors.js';
import type { JwtPayload } from '../../shared/types.js';
import type { AuditService } from '../audit/audit.service.js';
import type { AuthRepository, UserAuthRow } from './auth.repository.js';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 5 * 60 * 1000;

interface OtpRecord {
  codeHash: string;
  expiresAt: number;
}

const otpStore = new Map<string, OtpRecord>();

// Valid Argon2id hash verified for non-existent phone numbers to preserve constant-time login
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$dGhpc2lzYWR1bW15c2FsdA$K3/R9A8hZ0lB4kP4eM4jW2cS0e2R8L2iT2Y5xN1oR2M';

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface AuthServiceOptions {
  jwtAccessTtl: string;
  refreshTokenTtlDays: number;
  signJwt: (payload: JwtPayload) => string;
}

export function parseTtlToSeconds(ttl: string): number {
  const trimmed = ttl.trim().toLowerCase();
  if (trimmed === 'never' || trimmed === 'none') {
    return 315360000;
  }
  const match = /^(\d+)(s|m|h|d)?$/i.exec(trimmed);
  if (!match) {
    return 315360000;
  }
  const value = Number(match[1]);
  const unit = (match[2] ?? 's').toLowerCase();
  if (unit === 's') return value;
  if (unit === 'm') return value * 60;
  if (unit === 'h') return value * 3600;
  return value * 86400;
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function toUserProfile(row: UserAuthRow): UserProfile {
  return {
    id: row.id,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    accessLevel: row.accessLevel,
    accessTitle: row.accessTitle,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    managerId: row.managerId,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export class AuthService {
  private readonly accessTtlSeconds: number;

  constructor(
    private readonly repo: AuthRepository,
    private readonly audit: AuditService,
    private readonly options: AuthServiceOptions,
  ) {
    this.accessTtlSeconds = parseTtlToSeconds(options.jwtAccessTtl);
  }

  private generateRefreshToken(): { raw: string; hash: string } {
    const raw = crypto.randomBytes(32).toString('base64url');
    return { raw, hash: hashRefreshToken(raw) };
  }

  private buildSession(user: UserAuthRow, rawRefreshToken: string): AuthSessionData {
    const accessToken = this.options.signJwt({
      sub: user.id,
      lvl: user.accessLevel as AccessLevelValue,
      mcp: user.mustChangePassword,
    });
    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: this.accessTtlSeconds,
      user: toUserProfile(user),
    };
  }

  async login(
    input: { username: string; password: string },
    meta: RequestMeta,
  ): Promise<AuthSessionData> {
    const user = await this.repo.findUserByUsername(input.username);

    if (!user) {
      await argon2.verify(DUMMY_ARGON2_HASH, input.password).catch(() => false);
      await this.audit.log({
        actorUserId: null,
        action: 'auth.login.failed',
        entityType: 'user',
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { reason: 'unknown_phone' },
      });
      throw appError('AUTH_INVALID_CREDENTIALS');
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      await this.audit.log({
        actorUserId: user.id,
        action: 'auth.login.locked',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      throw appError('AUTH_ACCOUNT_LOCKED');
    }

    const validPassword = await argon2.verify(user.passwordHash, input.password).catch(() => false);

    if (!validPassword) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCK_DURATION_MS) : null;
      await this.repo.recordFailedLogin(user.id, nextCount, lockedUntil);
      await this.audit.log({
        actorUserId: user.id,
        action: shouldLock ? 'auth.login.locked' : 'auth.login.failed',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { failedLoginCount: nextCount },
      });
      if (shouldLock) {
        throw appError('AUTH_ACCOUNT_LOCKED');
      }
      throw appError('AUTH_INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      await this.audit.log({
        actorUserId: user.id,
        action: 'auth.login.inactive',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      throw forbidden('Account is deactivated');
    }

    return this.issueSessionForUser(user, now, meta);
  }

  private async issueSessionForUser(
    user: UserAuthRow,
    now: Date,
    meta: RequestMeta,
  ): Promise<AuthSessionData> {
    await this.repo.recordSuccessfulLogin(user.id, now);
    const updatedUser: UserAuthRow = {
      ...user,
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
    };

    const { raw, hash } = this.generateRefreshToken();
    const expiresAt = new Date(
      now.getTime() + this.options.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    await this.repo.insertRefreshToken({
      id: uuidv7(),
      userId: user.id,
      tokenHash: hash,
      expiresAt,
      userAgent: meta.userAgent,
      ip: meta.ip,
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'auth.login.success',
      entityType: 'user',
      entityId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return this.buildSession(updatedUser, raw);
  }

  async loginAndSendOtp(
    input: { username: string; password: string },
    meta: RequestMeta,
  ): Promise<{ otpRequired: true; phone: string; expiresInSeconds: number }> {
    const user = await this.repo.findUserByUsername(input.username);

    if (!user) {
      await argon2.verify(DUMMY_ARGON2_HASH, input.password).catch(() => false);
      await this.audit.log({
        actorUserId: null,
        action: 'auth.login.failed',
        entityType: 'user',
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { reason: 'unknown_phone' },
      });
      throw appError('AUTH_INVALID_CREDENTIALS');
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      await this.audit.log({
        actorUserId: user.id,
        action: 'auth.login.locked',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      throw appError('AUTH_ACCOUNT_LOCKED');
    }

    const validPassword = await argon2.verify(user.passwordHash, input.password).catch(() => false);
    if (!validPassword) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock ? new Date(now.getTime() + LOCK_DURATION_MS) : null;
      await this.repo.recordFailedLogin(user.id, nextCount, lockedUntil);
      await this.audit.log({
        actorUserId: user.id,
        action: shouldLock ? 'auth.login.locked' : 'auth.login.failed',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
        metadata: { failedLoginCount: nextCount },
      });
      if (shouldLock) {
        throw appError('AUTH_ACCOUNT_LOCKED');
      }
      throw appError('AUTH_INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      await this.audit.log({
        actorUserId: user.id,
        action: 'auth.login.inactive',
        entityType: 'user',
        entityId: user.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      throw forbidden('Account is deactivated');
    }

    const res = await this.issueAndDeliverOtp(user.phone);
    return {
      otpRequired: true,
      phone: user.phone,
      expiresInSeconds: res.expiresInSeconds,
    };
  }

  private async issueAndDeliverOtp(phone: string): Promise<{ sent: boolean; expiresInSeconds: number }> {
    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(phone, {
      codeHash: hashRefreshToken(code),
      expiresAt: Date.now() + OTP_TTL_MS,
    });

    // Always log OTP on the server side only (never returned in API response)
    console.info(`\n[OTP] Login code for ${phone}: ${code} (valid 5 min)\n`);

    // Send real SMS if Twilio or SMS_WEBHOOK_URL is configured in backend/.env
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM_PHONE;
    const smsWebhook = process.env.SMS_WEBHOOK_URL;
    const smsMessage = `Your Community Care Logger login OTP is ${code}. Valid for 5 minutes.`;

    if (twilioSid && twilioToken && twilioFrom) {
      const params = new URLSearchParams({
        To: phone,
        From: twilioFrom,
        Body: smsMessage,
      });
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        },
      ).catch((err: unknown) => {
        console.warn('[OTP] Twilio SMS delivery failed:', err);
      });
    } else if (smsWebhook) {
      await fetch(smsWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: phone, message: smsMessage, otp: code }),
      }).catch((err: unknown) => {
        console.warn('[OTP] SMS webhook delivery failed:', err);
      });
    }

    return {
      sent: true,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    };
  }

  async requestOtp(phone: string): Promise<{ sent: boolean; expiresInSeconds: number }> {
    const user = await this.repo.findUserByPhone(phone);
    if (!user || !user.isActive) {
      throw appError('AUTH_INVALID_CREDENTIALS');
    }
    return this.issueAndDeliverOtp(user.phone);
  }

  async verifyOtp(
    input: { phone: string; otp: string },
    meta: RequestMeta,
  ): Promise<AuthSessionData> {
    const record = otpStore.get(input.phone);
    if (!record || record.expiresAt < Date.now() || record.codeHash !== hashRefreshToken(input.otp)) {
      throw appError('AUTH_INVALID_CREDENTIALS');
    }

    const user = await this.repo.findUserByPhone(input.phone);
    if (!user) {
      throw appError('AUTH_INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw forbidden('Account is deactivated');
    }

    otpStore.delete(input.phone);
    return this.issueSessionForUser(user, new Date(), meta);
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<AuthSessionData> {
    const tokenHash = hashRefreshToken(refreshToken);
    const existing = await this.repo.findRefreshTokenByHash(tokenHash);

    if (!existing) {
      throw appError('AUTH_TOKEN_INVALID');
    }

    if (existing.revokedAt !== null) {
      await this.repo.revokeAllUserRefreshTokens(existing.userId);
      await this.audit.log({
        actorUserId: existing.userId,
        action: 'auth.refresh.reused',
        entityType: 'refresh_token',
        entityId: existing.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      throw appError('AUTH_TOKEN_REUSED');
    }

    const now = new Date();
    if (existing.expiresAt <= now) {
      throw appError('AUTH_TOKEN_EXPIRED');
    }

    const user = await this.repo.findUserById(existing.userId);
    if (!user || !user.isActive) {
      throw appError('AUTH_TOKEN_INVALID');
    }

    const { raw: newRaw, hash: newHash } = this.generateRefreshToken();
    const newExpiresAt = new Date(
      now.getTime() + this.options.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    const rotated = await this.repo.rotateRefreshToken({
      oldTokenId: existing.id,
      newTokenId: uuidv7(),
      userId: user.id,
      newTokenHash: newHash,
      newExpiresAt,
      userAgent: meta.userAgent,
      ip: meta.ip,
    });

    if (!rotated) {
      await this.repo.revokeAllUserRefreshTokens(user.id);
      throw appError('AUTH_TOKEN_REUSED');
    }

    return this.buildSession(user, newRaw);
  }

  async logout(userId: string, refreshToken: string, meta: RequestMeta): Promise<void> {
    const tokenHash = hashRefreshToken(refreshToken);
    await this.repo.revokeRefreshTokenByHash(tokenHash);
    await this.audit.log({
      actorUserId: userId,
      action: 'auth.logout',
      entityType: 'user',
      entityId: userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw appError('AUTH_TOKEN_INVALID');
    }
    return toUserProfile(user);
  }

  async changePassword(
    userId: string,
    input: { currentPassword: string; newPassword: string },
    meta: RequestMeta,
  ): Promise<UserProfile> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw appError('AUTH_TOKEN_INVALID');
    }

    const matches = await argon2
      .verify(user.passwordHash, input.currentPassword)
      .catch(() => false);
    if (!matches) {
      throw appError('AUTH_CURRENT_PASSWORD_INVALID');
    }

    const newHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
    await this.repo.updatePasswordAndRevokeTokens(userId, newHash);

    await this.audit.log({
      actorUserId: userId,
      action: 'auth.password.changed',
      entityType: 'user',
      entityId: userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return toUserProfile({
      ...user,
      mustChangePassword: false,
      failedLoginCount: 0,
      lockedUntil: null,
    });
  }
}
