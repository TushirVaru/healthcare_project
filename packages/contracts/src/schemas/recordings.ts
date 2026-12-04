import { z } from 'zod';
import { isoDatetimeSchema, uuidSchema } from './common.js';
import { recordingSummarySchema } from './logs.js';

export const createUploadUrlRequestSchema = z.object({
  logId: uuidSchema,
  kind: z.enum(['voice', 'video']),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i, 'sha256 must be a 64-character hex string'),
  durationMs: z.number().int().positive(),
  mimeType: z.string().trim().min(1).max(50),
});

export type CreateUploadUrlRequest = z.infer<typeof createUploadUrlRequestSchema>;

export const uploadUrlDataSchema = z.object({
  recordingId: uuidSchema,
  uploadUrl: z.string(),
  expiresAt: isoDatetimeSchema,
});

export type UploadUrlData = z.infer<typeof uploadUrlDataSchema>;

export const completeRecordingDataSchema = recordingSummarySchema;

export const playbackUrlDataSchema = z.object({
  recordingId: uuidSchema,
  playbackUrl: z.string(),
  expiresAt: isoDatetimeSchema,
  mimeType: z.string(),
  durationMs: z.number().int().positive(),
});

export type PlaybackUrlData = z.infer<typeof playbackUrlDataSchema>;
