import { z } from 'zod';
import {
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../limits.js';
import {
  e164PhoneSchema,
  isoDatetimeSchema,
  paginationQuerySchema,
  uuidSchema,
} from './common.js';

export const workerStatusSchema = z.enum(['active', 'inactive']);
export type WorkerStatus = z.infer<typeof workerStatusSchema>;

export const workerListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  status: workerStatusSchema.optional(),
});

export type WorkerListQuery = z.infer<typeof workerListQuerySchema>;

export const createWorkerRequestSchema = z.object({
  fullName: z.string().trim().min(1).max(FULL_NAME_MAX_LENGTH),
  phone: e164PhoneSchema,
  temporaryPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Temporary password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH)
    .optional(),
});

export type CreateWorkerRequest = z.infer<typeof createWorkerRequestSchema>;

export const updateWorkerStatusRequestSchema = z.object({
  status: workerStatusSchema,
});

export type UpdateWorkerStatusRequest = z.infer<typeof updateWorkerStatusRequestSchema>;

export const workerSummarySchema = z.object({
  id: uuidSchema,
  fullName: z.string(),
  phone: z.string(),
  accessLevel: z.number().int(),
  accessTitle: z.string(),
  isActive: z.boolean(),
  status: workerStatusSchema,
  mustChangePassword: z.boolean(),
  assignedPatientCount: z.number().int().min(0),
  logCount: z.number().int().min(0),
  lastLoginAt: isoDatetimeSchema.nullable(),
  createdAt: isoDatetimeSchema,
});

export type WorkerSummary = z.infer<typeof workerSummarySchema>;

export const createWorkerDataSchema = z.object({
  worker: workerSummarySchema,
  temporaryPassword: z.string(),
});

export type CreateWorkerData = z.infer<typeof createWorkerDataSchema>;
