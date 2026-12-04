import { and, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patientLogs, patients, recordings } from '../../db/schema/index.js';
import type { RecordingDbRow } from '../patient-logs/patient-log.mapper.js';

export interface RecordingWithOwnership extends RecordingDbRow {
  healthWorkerId: string;
  storageKey: string;
  sha256: string;
  assignedWorkerId: string | null;
}

export interface LogOwnershipRow {
  id: string;
  healthWorkerId: string;
  assignedWorkerId: string | null;
  clientCreatedAt: Date;
}

export class RecordingsRepository {
  constructor(private readonly db: Database) {}

  async findLogOwnership(logId: string): Promise<LogOwnershipRow | null> {
    const rows = await this.db
      .select({
        id: patientLogs.id,
        healthWorkerId: patientLogs.healthWorkerId,
        assignedWorkerId: patients.assignedWorkerId,
        clientCreatedAt: patientLogs.clientCreatedAt,
      })
      .from(patientLogs)
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .where(eq(patientLogs.id, logId))
      .limit(1);

    return rows[0] ?? null;
  }

  async findByLogAndKind(logId: string, kind: number): Promise<{ id: string } | null> {
    const rows = await this.db
      .select({ id: recordings.id })
      .from(recordings)
      .where(and(eq(recordings.patientLogId, logId), eq(recordings.kind, kind)))
      .limit(1);
    return rows[0] ?? null;
  }

  async insertRecording(input: {
    id: string;
    patientLogId: string;
    healthWorkerId: string;
    kind: number;
    storageKey: string;
    mimeType: string;
    durationMs: number;
    sizeBytes: number;
    sha256: string;
    clientCreatedAt: Date;
  }): Promise<void> {
    await this.db.insert(recordings).values({
      id: input.id,
      patientLogId: input.patientLogId,
      healthWorkerId: input.healthWorkerId,
      kind: input.kind,
      storageKey: input.storageKey,
      mimeType: input.mimeType,
      durationMs: input.durationMs,
      sizeBytes: input.sizeBytes,
      sha256: input.sha256.toLowerCase(),
      uploadStatus: 0,
      uploadedAt: null,
      clientCreatedAt: input.clientCreatedAt,
    });
  }

  async findByIdWithOwnership(recordingId: string): Promise<RecordingWithOwnership | null> {
    const rows = await this.db
      .select({
        id: recordings.id,
        patientLogId: recordings.patientLogId,
        kind: recordings.kind,
        mimeType: recordings.mimeType,
        durationMs: recordings.durationMs,
        sizeBytes: recordings.sizeBytes,
        uploadStatus: recordings.uploadStatus,
        uploadedAt: recordings.uploadedAt,
        clientCreatedAt: recordings.clientCreatedAt,
        healthWorkerId: recordings.healthWorkerId,
        storageKey: recordings.storageKey,
        sha256: recordings.sha256,
        assignedWorkerId: patients.assignedWorkerId,
      })
      .from(recordings)
      .innerJoin(patientLogs, eq(patientLogs.id, recordings.patientLogId))
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .where(eq(recordings.id, recordingId))
      .limit(1);

    return rows[0] ?? null;
  }

  async updateUploadStatus(
    recordingId: string,
    uploadStatus: 1 | 2,
    uploadedAt: Date | null,
  ): Promise<RecordingDbRow | null> {
    const rows = await this.db
      .update(recordings)
      .set({
        uploadStatus,
        uploadedAt,
      })
      .where(eq(recordings.id, recordingId))
      .returning({
        id: recordings.id,
        patientLogId: recordings.patientLogId,
        kind: recordings.kind,
        mimeType: recordings.mimeType,
        durationMs: recordings.durationMs,
        sizeBytes: recordings.sizeBytes,
        uploadStatus: recordings.uploadStatus,
        uploadedAt: recordings.uploadedAt,
        clientCreatedAt: recordings.clientCreatedAt,
      });

    return rows[0] ?? null;
  }
}
