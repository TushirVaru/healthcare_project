import { z } from 'zod';
import { MAX_ASSIGNMENT_BATCH } from '../limits.js';
import { uuidSchema } from './common.js';
import { patientSchema } from './patients.js';

export const assignPatientsRequestSchema = z.object({
  patientIds: z.array(uuidSchema).min(1).max(MAX_ASSIGNMENT_BATCH),
  healthWorkerId: uuidSchema,
});

export type AssignPatientsRequest = z.infer<typeof assignPatientsRequestSchema>;

export const unassignPatientsRequestSchema = z.object({
  patientIds: z.array(uuidSchema).min(1).max(MAX_ASSIGNMENT_BATCH),
});

export type UnassignPatientsRequest = z.infer<typeof unassignPatientsRequestSchema>;

export const assignmentResultDataSchema = z.object({
  updatedCount: z.number().int().min(0),
  patients: z.array(patientSchema),
});

export type AssignmentResultData = z.infer<typeof assignmentResultDataSchema>;
