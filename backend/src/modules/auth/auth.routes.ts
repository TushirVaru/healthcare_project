import {
  authSessionDataSchema,
  changePasswordRequestSchema,
  envelopeSchema,
  loginRequestSchema,
  logoutRequestSchema,
  refreshRequestSchema,
  userProfileSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ok } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';

export interface AuthRoutesOptions {
  jwtAccessTtl: string;
  refreshTokenTtlDays: number;
}

const logoutDataSchema = z.object({
  success: z.boolean(),
});

const otpRequestBodySchema = z.object({
  phone: z.string().trim().min(7),
});

const otpRequestDataSchema = z.object({
  sent: z.boolean(),
  expiresInSeconds: z.number().int(),
});

const loginOtpDataSchema = z.object({
  otpRequired: z.literal(true),
  phone: z.string(),
  expiresInSeconds: z.number().int(),
});

const otpVerifyBodySchema = z.object({
  phone: z.string().trim().min(7),
  otp: z.string().trim().length(6),
});

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (app, opts) => {
  const repo = new AuthRepository(app.db);
  const audit = new AuditService(app.db);
  const service = new AuthService(repo, audit, {
    jwtAccessTtl: opts.jwtAccessTtl,
    refreshTokenTtlDays: opts.refreshTokenTtlDays,
    signJwt: (payload) => app.jwt.sign(payload),
  });

  app.post(
    '/login',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Authenticate with phone and password',
        body: loginRequestSchema,
        response: {
          200: envelopeSchema(authSessionDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.login(request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.post(
    '/login-otp',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Verify phone and password, then issue server-side / SMS OTP',
        body: loginRequestSchema,
        response: {
          200: envelopeSchema(loginOtpDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.loginAndSendOtp(request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.post(
    '/otp/request',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Request a 6-digit login OTP for a registered phone number',
        body: otpRequestBodySchema,
        response: {
          200: envelopeSchema(otpRequestDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.requestOtp(request.body.phone);
      return ok(data);
    },
  );

  app.post(
    '/otp/verify',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Verify 6-digit OTP and sign in',
        body: otpVerifyBodySchema,
        response: {
          200: envelopeSchema(authSessionDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.verifyOtp(request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.post(
    '/refresh',
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a fresh access token',
        body: refreshRequestSchema,
        response: {
          200: envelopeSchema(authSessionDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.refresh(request.body.refreshToken, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.post(
    '/logout',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Auth'],
        summary: 'Revoke refresh token',
        security: [{ bearerAuth: [] }],
        body: logoutRequestSchema,
        response: {
          200: envelopeSchema(logoutDataSchema),
        },
      },
    },
    async (request) => {
      await service.logout(request.user.id, request.body.refreshToken, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok({ success: true });
    },
  );

  app.get(
    '/me',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Auth'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        response: {
          200: envelopeSchema(userProfileSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getMe(request.user.id);
      return ok(data);
    },
  );

  app.post(
    '/change-password',
    {
      preHandler: [app.authenticate],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
      schema: {
        tags: ['Auth'],
        summary: 'Change authenticated user password',
        security: [{ bearerAuth: [] }],
        body: changePasswordRequestSchema,
        response: {
          200: envelopeSchema(userProfileSchema),
        },
      },
    },
    async (request) => {
      const data = await service.changePassword(request.user.id, request.body, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );
};
