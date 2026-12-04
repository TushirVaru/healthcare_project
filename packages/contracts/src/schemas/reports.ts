import { z } from 'zod';
import { isoDatetimeSchema, uuidSchema } from './common.js';
import { patientLogSchema } from './logs.js';
import { patientSchema } from './patients.js';

export const dateRangeQuerySchema = z.object({
  from: isoDatetimeSchema.optional(),
  to: isoDatetimeSchema.optional(),
});

export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

export const mapLogsQuerySchema = dateRangeQuerySchema.extend({
  workerId: uuidSchema.optional(),
  urgent: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  followUp: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  bbox: z.string().trim().min(1).optional(),
});

export type MapLogsQuery = z.infer<typeof mapLogsQuerySchema>;

export const geoJsonLogFeatureSchema = z.object({
  type: z.literal('Feature'),
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number()]),
  }),
  properties: z.object({
    id: uuidSchema,
    patientId: uuidSchema,
    patientName: z.string(),
    patientAddress: z.string().optional(),
    healthWorkerId: uuidSchema,
    clientCreatedAt: isoDatetimeSchema,
    isUrgent: z.boolean(),
    followUpRequired: z.boolean(),
    spo2Percent: z.number().int().nullable(),
    bpSystolicMmHg: z.number().int().nullable(),
    bpDiastolicMmHg: z.number().int().nullable(),
    heartRateBpm: z.number().int().nullable(),
  }),
});

export const geoJsonFeatureCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(geoJsonLogFeatureSchema),
});

export type GeoJsonFeatureCollection = z.infer<typeof geoJsonFeatureCollectionSchema>;

export const dailyLogCountSchema = z.object({
  date: z.string(),
  count: z.number().int().min(0),
});

export const workerStatsDataSchema = z.object({
  totalLogs: z.number().int().min(0),
  patientsSeen: z.number().int().min(0),
  activeDays: z.number().int().min(0),
  voiceCoveragePct: z.number().min(0).max(100),
  videoCoveragePct: z.number().min(0).max(100),
  goodLocationPct: z.number().min(0).max(100),
  urgentLogs: z.number().int().min(0),
  followUpsDue: z.number().int().min(0),
  avgSpo2Percent: z.number().nullable(),
  avgBpSystolicMmHg: z.number().nullable(),
  avgBpDiastolicMmHg: z.number().nullable(),
  dailyLogs: z.array(dailyLogCountSchema),
});

export type WorkerStatsData = z.infer<typeof workerStatsDataSchema>;

export const adminSummaryDataSchema = z.object({
  totalLogs: z.number().int().min(0),
  totalPatients: z.number().int().min(0),
  assignedPatients: z.number().int().min(0),
  unassignedPatients: z.number().int().min(0),
  activeWorkers: z.number().int().min(0),
  urgentLogs: z.number().int().min(0),
  followUpsDue: z.number().int().min(0),
  voiceCoveragePct: z.number().min(0).max(100),
  videoCoveragePct: z.number().min(0).max(100),
  goodLocationPct: z.number().min(0).max(100),
  dailyLogs: z.array(dailyLogCountSchema),
});

export type AdminSummaryData = z.infer<typeof adminSummaryDataSchema>;

export const workerLeaderboardRowSchema = z.object({
  workerId: uuidSchema,
  fullName: z.string(),
  phone: z.string(),
  isActive: z.boolean(),
  assignedPatients: z.number().int().min(0),
  totalLogs: z.number().int().min(0),
  patientsSeen: z.number().int().min(0),
  voiceCoveragePct: z.number().min(0).max(100),
  videoCoveragePct: z.number().min(0).max(100),
  goodLocationPct: z.number().min(0).max(100),
  urgentLogs: z.number().int().min(0),
});

export type WorkerLeaderboardRow = z.infer<typeof workerLeaderboardRowSchema>;

export const patientReportDataSchema = z.object({
  patient: patientSchema,
  logs: z.array(patientLogSchema),
});

export type PatientReportData = z.infer<typeof patientReportDataSchema>;
