import { z } from 'zod';
import { LocationStatus, RecordingUploadStatus } from '../codes.js';
import {
  BLOOD_GLUCOSE_MAX,
  BLOOD_GLUCOSE_MIN,
  BP_DIASTOLIC_MAX,
  BP_DIASTOLIC_MIN,
  BP_SYSTOLIC_MAX,
  BP_SYSTOLIC_MIN,
  HEART_RATE_MAX,
  HEART_RATE_MIN,
  NOTES_MAX_LENGTH,
  SPO2_MAX,
  SPO2_MIN,
} from '../limits.js';
import {
  dateYyyyMmDdSchema,
  isoDatetimeSchema,
  locationInputSchema,
  paginationQuerySchema,
  uuidSchema,
} from './common.js';
import { patientSexSchema } from './patients.js';

export const recordingSummarySchema = z.object({
  id: uuidSchema,
  patientLogId: uuidSchema,
  kind: z.enum(['voice', 'video']),
  mimeType: z.string(),
  durationMs: z.number().int().positive(),
  sizeBytes: z.number().int().positive(),
  uploadStatus: z.union([
    z.literal(RecordingUploadStatus.PENDING),
    z.literal(RecordingUploadStatus.UPLOADED),
    z.literal(RecordingUploadStatus.FAILED),
  ]),
  uploadedAt: isoDatetimeSchema.nullable(),
  clientCreatedAt: isoDatetimeSchema,
});

export type RecordingSummary = z.infer<typeof recordingSummarySchema>;

export const createPatientLogRequestSchema = z
  .object({
    id: uuidSchema,
    patientId: uuidSchema,
    clientCreatedAt: isoDatetimeSchema,
    notes: z.string().trim().max(NOTES_MAX_LENGTH).nullable().optional(),
    spo2Percent: z.number().int().min(SPO2_MIN).max(SPO2_MAX).nullable().optional(),
    bpSystolicMmHg: z
      .number()
      .int()
      .min(BP_SYSTOLIC_MIN)
      .max(BP_SYSTOLIC_MAX)
      .nullable()
      .optional(),
    bpDiastolicMmHg: z
      .number()
      .int()
      .min(BP_DIASTOLIC_MIN)
      .max(BP_DIASTOLIC_MAX)
      .nullable()
      .optional(),
    heartRateBpm: z
      .number()
      .int()
      .min(HEART_RATE_MIN)
      .max(HEART_RATE_MAX)
      .nullable()
      .optional(),
    bloodGlucoseMmolL: z
      .number()
      .min(BLOOD_GLUCOSE_MIN)
      .max(BLOOD_GLUCOSE_MAX)
      .nullable()
      .optional(),
    isUrgent: z.boolean().default(false),
    followUpRequired: z.boolean().default(false),
    followUpDate: dateYyyyMmDdSchema.nullable().optional(),
    location: locationInputSchema,
  })
  .superRefine((data, ctx) => {
    const sysPresent = data.bpSystolicMmHg !== null && data.bpSystolicMmHg !== undefined;
    const diaPresent = data.bpDiastolicMmHg !== null && data.bpDiastolicMmHg !== undefined;

    if (sysPresent !== diaPresent) {
      ctx.addIssue({
        code: 'custom',
        message: 'Both systolic and diastolic blood pressure values must be provided together',
        path: [sysPresent ? 'bpDiastolicMmHg' : 'bpSystolicMmHg'],
      });
    } else if (
      sysPresent &&
      diaPresent &&
      (data.bpDiastolicMmHg as number) >= (data.bpSystolicMmHg as number)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Diastolic blood pressure must be lower than systolic blood pressure',
        path: ['bpDiastolicMmHg'],
      });
    }

    if (data.followUpRequired && !data.followUpDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'Follow-up date is required when follow-up is enabled',
        path: ['followUpDate'],
      });
    }
    if (!data.followUpRequired && data.followUpDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'Follow-up date must be omitted when follow-up is not required',
        path: ['followUpDate'],
      });
    }
  });

export type CreatePatientLogRequest = z.infer<typeof createPatientLogRequestSchema>;

export const patientLogSchema = z.object({
  id: uuidSchema,
  patientId: uuidSchema,
  healthWorkerId: uuidSchema,
  healthWorkerName: z.string().nullable().optional(),
  patient: z
    .object({
      id: uuidSchema,
      fullName: z.string(),
      ageYears: z.number().int(),
      sex: patientSexSchema,
    })
    .optional(),
  notes: z.string().nullable(),
  spo2Percent: z.number().int().nullable(),
  bpSystolicMmHg: z.number().int().nullable(),
  bpDiastolicMmHg: z.number().int().nullable(),
  heartRateBpm: z.number().int().nullable(),
  bloodGlucoseMmolL: z.number().nullable(),
  isUrgent: z.boolean(),
  followUpRequired: z.boolean(),
  followUpDate: dateYyyyMmDdSchema.nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  locationAccuracyM: z.number().nullable(),
  locationCapturedAt: isoDatetimeSchema.nullable(),
  locationStatus: z.union([
    z.literal(LocationStatus.OK),
    z.literal(LocationStatus.LOW_ACCURACY),
    z.literal(LocationStatus.NO_FIX),
    z.literal(LocationStatus.PERMISSION_DENIED),
  ]),
  locationIsMocked: z.boolean(),
  locationAddress: z.string().nullable().optional(),
  clientCreatedAt: isoDatetimeSchema,
  receivedAt: isoDatetimeSchema,
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
  recordings: z.array(recordingSummarySchema),
});

export type PatientLogDto = z.infer<typeof patientLogSchema>;

export const patientLogsQuerySchema = paginationQuerySchema;

export const adminLogListQuerySchema = paginationQuerySchema.extend({
  workerId: uuidSchema.optional(),
  patientId: uuidSchema.optional(),
  from: isoDatetimeSchema.optional(),
  to: isoDatetimeSchema.optional(),
  urgent: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  followUp: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().min(1).optional(),
});

export type AdminLogListQuery = z.infer<typeof adminLogListQuerySchema>;
