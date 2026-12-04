import { z } from 'zod';
import { PatientSex } from '../codes.js';
import { AGE_MAX_YEARS, AGE_MIN_YEARS } from '../limits.js';
import { isoDatetimeSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const patientSexSchema = z.union([
  z.literal(PatientSex.NOT_KNOWN),
  z.literal(PatientSex.MALE),
  z.literal(PatientSex.FEMALE),
  z.literal(PatientSex.NOT_APPLICABLE),
]);

export const assignedWorkerSummarySchema = z.object({
  id: uuidSchema,
  fullName: z.string(),
  phone: z.string(),
  isActive: z.boolean(),
});

export const patientSchema = z.object({
  id: uuidSchema,
  fullName: z.string(),
  ageYears: z.number().int().min(AGE_MIN_YEARS).max(AGE_MAX_YEARS),
  sex: patientSexSchema,
  phone: z.string().nullable(),
  addressLine: z.string(),
  locality: z.string(),
  city: z.string(),
  postalCode: z.string(),
  assignedWorkerId: uuidSchema.nullable(),
  assignedWorker: assignedWorkerSummarySchema.nullable(),
  lastLogAt: isoDatetimeSchema.nullable(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});

export type PatientDto = z.infer<typeof patientSchema>;

export const mePatientListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  locality: z.string().trim().min(1).optional(),
});

export type MePatientListQuery = z.infer<typeof mePatientListQuerySchema>;

export const adminPatientListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).optional(),
  locality: z.string().trim().min(1).optional(),
  city: z.string().trim().min(1).optional(),
  postalCode: z.string().trim().min(1).optional(),
  ageMin: z.coerce.number().int().min(AGE_MIN_YEARS).max(AGE_MAX_YEARS).optional(),
  ageMax: z.coerce.number().int().min(AGE_MIN_YEARS).max(AGE_MAX_YEARS).optional(),
  sex: z.coerce
    .number()
    .int()
    .refine(
      (v) =>
        v === PatientSex.NOT_KNOWN ||
        v === PatientSex.MALE ||
        v === PatientSex.FEMALE ||
        v === PatientSex.NOT_APPLICABLE,
      'Invalid sex code',
    )
    .optional(),
  assigned: z.string().trim().min(1).optional(),
});

export type AdminPatientListQuery = z.infer<typeof adminPatientListQuerySchema>;

export const patientFiltersDataSchema = z.object({
  localities: z.array(z.string()),
  cities: z.array(z.string()),
  postalCodes: z.array(z.string()),
});

export type PatientFiltersData = z.infer<typeof patientFiltersDataSchema>;
