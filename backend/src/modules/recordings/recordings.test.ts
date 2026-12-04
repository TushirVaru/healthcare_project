import { describe, expect, it, vi } from 'vitest';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { RecordingKind, RecordingUploadStatus } from '../../shared/constants/codes.js';
import type { StorageAdapter } from '../../storage/adapter.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RecordingsRepository } from './recordings.repository.js';
import { buildRecordingStorageKey, RecordingsService } from './recordings.service.js';

describe('RecordingsService unit tests', () => {
  const worker = {
    id: '01950000-0000-7000-8000-000000000201',
    accessLevel: AccessLevel.HEALTH_WORKER,
  };
  const logId = '01950000-0000-7000-8200-000000000001';
  const recId = '01950000-0000-7000-8300-000000000001';

  it('builds safe server-only storage keys', () => {
    const key = buildRecordingStorageKey({
      createdAt: new Date('2026-12-03T10:00:00Z'),
      healthWorkerId: worker.id,
      recordingId: recId,
      kind: 'video',
    });
    expect(key).toBe(`recordings/2026/12/${worker.id}/${recId}.mp4`);
  });

  it('rejects video > 21s with RECORDING_TOO_LONG and > 50 MiB with RECORDING_TOO_LARGE', async () => {
    const service = new RecordingsService(
      {} as RecordingsRepository,
      {} as StorageAdapter,
      {} as AuditService,
    );

    await expect(
      service.createUploadUrl(worker, {
        logId,
        kind: 'video',
        sizeBytes: 1024,
        sha256: 'a'.repeat(64),
        durationMs: 25000,
        mimeType: 'video/mp4',
      }),
    ).rejects.toMatchObject({ code: 'RECORDING_TOO_LONG', statusCode: 422 });

    await expect(
      service.createUploadUrl(worker, {
        logId,
        kind: 'video',
        sizeBytes: 60_000_000,
        sha256: 'a'.repeat(64),
        durationMs: 10000,
        mimeType: 'video/mp4',
      }),
    ).rejects.toMatchObject({ code: 'RECORDING_TOO_LARGE', statusCode: 413 });
  });

  it('marks FAILED and throws RECORDING_VERIFICATION_FAILED on SHA-256 mismatch', async () => {
    const repo: Partial<RecordingsRepository> = {
      findByIdWithOwnership: vi.fn().mockResolvedValue({
        id: recId,
        patientLogId: logId,
        kind: RecordingKind.VOICE,
        mimeType: 'audio/mp4',
        durationMs: 5000,
        sizeBytes: 100,
        uploadStatus: RecordingUploadStatus.PENDING,
        uploadedAt: null,
        clientCreatedAt: new Date(),
        healthWorkerId: worker.id,
        assignedWorkerId: worker.id,
        storageKey: `recordings/2026/12/${worker.id}/${recId}.m4a`,
        sha256: 'a'.repeat(64),
      }),
      updateUploadStatus: vi.fn().mockResolvedValue(null),
    };
    const storage: Partial<StorageAdapter> = {
      headObject: vi.fn().mockResolvedValue({ sizeBytes: 100, sha256: 'b'.repeat(64) }),
    };
    const service = new RecordingsService(
      repo as RecordingsRepository,
      storage as StorageAdapter,
      { log: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.completeUpload(worker, recId, { ip: null, userAgent: null }),
    ).rejects.toMatchObject({ code: 'RECORDING_VERIFICATION_FAILED', statusCode: 422 });
    expect(repo.updateUploadStatus).toHaveBeenCalledWith(recId, RecordingUploadStatus.FAILED, null);
  });
});
