import { z } from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../limits.js';
import { e164PhoneSchema, isoDatetimeSchema, uuidSchema } from './common.js';

export const loginRequestSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const userProfileSchema = z.object({
  id: uuidSchema,
  fullName: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  accessLevel: z.number().int(),
  accessTitle: z.string(),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  managerId: uuidSchema.nullable(),
  lastLoginAt: isoDatetimeSchema.nullable(),
  createdAt: isoDatetimeSchema,
});

export type UserProfile = z.infer<typeof userProfileSchema>;

export const authSessionDataSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
  user: userProfileSchema,
});

export type AuthSessionData = z.infer<typeof authSessionDataSchema>;

export const refreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

export type RefreshRequest = z.infer<typeof refreshRequestSchema>;

export const logoutRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

export type LogoutRequest = z.infer<typeof logoutRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH),
});

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
