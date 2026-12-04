import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  integer,
  pgTable,
  smallint,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  RecordingKind,
  RecordingUploadStatus,
  VIDEO_DB_MAX_MS,
  VOICE_MAX_MS,
} from '@healthcare/contracts';
import { patientLogs } from './patient-logs.js';
import { users } from './users.js';

const KIND_LIST = [RecordingKind.VOICE, RecordingKind.VIDEO].join(',');

const UPLOAD_STATUS_LIST = [
  RecordingUploadStatus.PENDING,
  RecordingUploadStatus.UPLOADED,
  RecordingUploadStatus.FAILED,
].join(',');

export const recordings = pgTable(
  'recordings',
  {
    id: uuid('id').primaryKey(),
    patientLogId: uuid('patient_log_id')
      .notNull()
      .references(() => patientLogs.id),
    healthWorkerId: uuid('health_worker_id')
      .notNull()
      .references(() => users.id),
    kind: smallint('kind').notNull(),
    storageKey: varchar('storage_key', { length: 255 }).notNull().unique(),
    mimeType: varchar('mime_type', { length: 50 }).notNull().default('audio/mp4'),
    durationMs: integer('duration_ms').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    sha256: char('sha256', { length: 64 }).notNull(),
    uploadStatus: smallint('upload_status').notNull().default(RecordingUploadStatus.PENDING),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }),
    clientCreatedAt: timestamp('client_created_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('recordings_log_kind_unique').on(t.patientLogId, t.kind),
    index('recordings_log_idx').on(t.patientLogId),
    index('recordings_pending_idx')
      .on(t.healthWorkerId)
      .where(sql`upload_status <> ${sql.raw(String(RecordingUploadStatus.UPLOADED))}`),
    check('recordings_kind_check', sql`${t.kind} IN (${sql.raw(KIND_LIST)})`),
    check(
      'recordings_duration_ms_check',
      sql`${t.durationMs} > 0 AND ((${t.kind} = ${sql.raw(String(RecordingKind.VOICE))} AND ${t.durationMs} <= ${sql.raw(String(VOICE_MAX_MS))}) OR (${t.kind} = ${sql.raw(String(RecordingKind.VIDEO))} AND ${t.durationMs} <= ${sql.raw(String(VIDEO_DB_MAX_MS))}))`,
    ),
    check('recordings_size_bytes_check', sql`${t.sizeBytes} > 0`),
    check(
      'recordings_upload_status_check',
      sql`${t.uploadStatus} IN (${sql.raw(UPLOAD_STATUS_LIST)})`,
    ),
    check(
      'recordings_uploaded_at_consistent',
      sql`(${t.uploadStatus} = ${sql.raw(String(RecordingUploadStatus.UPLOADED))}) = (${t.uploadedAt} IS NOT NULL)`,
    ),
  ],
);

export type Recording = typeof recordings.$inferSelect;
export type NewRecording = typeof recordings.$inferInsert;
