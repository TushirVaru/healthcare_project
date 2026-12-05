import {
  RecordingKind,
  RecordingKindToName,
  RecordingNameToKind,
  RecordingUploadStatus,
  VIDEO_DB_MAX_MS,
  VIDEO_MAX_BYTES,
  VOICE_MAX_BYTES,
  VOICE_MAX_MS,
  type CreateUploadUrlRequest,
  type PlaybackUrlData,
  type RecordingSummary,
  type UploadUrlData,
} from '@healthcare/contracts';
import { v7 as uuidv7 } from 'uuid';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { appError, notFound } from '../../shared/errors.js';
import { normalizeMediaFileInPlace, probeMediaFile } from '../../shared/media-transcode.js';
import type { AuthUser } from '../../shared/types.js';
import type { StorageAdapter } from '../../storage/adapter.js';
import { resolveKeyWithinRoot } from '../../storage/key-validation.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.service.js';
import { toRecordingSummary } from '../patient-logs/patient-log.mapper.js';
import type { RecordingsRepository } from './recordings.repository.js';

const UPLOAD_TTL_SECONDS = 15 * 60;
const PLAYBACK_TTL_SECONDS = 5 * 60;

export function buildRecordingStorageKey(input: {
  createdAt: Date;
  healthWorkerId: string;
  recordingId: string;
  kind: 'voice' | 'video';
}): string {
  const yyyy = String(input.createdAt.getUTCFullYear());
  const mm = String(input.createdAt.getUTCMonth() + 1).padStart(2, '0');
  const ext = input.kind === 'voice' ? 'm4a' : 'mp4';
  return `recordings/${yyyy}/${mm}/${input.healthWorkerId}/${input.recordingId}.${ext}`;
}

export class RecordingsService {
  private static readonly inFlightNormalizations = new Map<string, Promise<void>>();

  constructor(
    private readonly repo: RecordingsRepository,
    private readonly storage: StorageAdapter,
    private readonly audit: AuditService,
  ) {}

  async createUploadUrl(actor: AuthUser, input: CreateUploadUrlRequest): Promise<UploadUrlData> {
    const maxDurationMs = input.kind === 'voice' ? VOICE_MAX_MS : VIDEO_DB_MAX_MS;
    const maxBytes = input.kind === 'voice' ? VOICE_MAX_BYTES : VIDEO_MAX_BYTES;

    if (input.durationMs > maxDurationMs) {
      throw appError('RECORDING_TOO_LONG');
    }
    if (input.sizeBytes > maxBytes) {
      throw appError('RECORDING_TOO_LARGE');
    }

    const log = await this.repo.findLogOwnership(input.logId);
    if (!log) {
      throw notFound('Patient log not found');
    }
    if (actor.accessLevel > AccessLevel.ADMINISTRATOR && log.healthWorkerId !== actor.id) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }

    const kindCode = RecordingNameToKind[input.kind];
    const existing = await this.repo.findByLogAndKind(input.logId, kindCode);
    if (existing) {
      throw appError('RECORDING_ALREADY_EXISTS');
    }

    const recordingId = uuidv7();
    const now = new Date();
    const storageKey = buildRecordingStorageKey({
      createdAt: now,
      healthWorkerId: log.healthWorkerId,
      recordingId,
      kind: input.kind,
    });

    try {
      await this.repo.insertRecording({
        id: recordingId,
        patientLogId: input.logId,
        healthWorkerId: log.healthWorkerId,
        kind: kindCode,
        storageKey,
        mimeType: input.mimeType,
        durationMs: input.durationMs,
        sizeBytes: input.sizeBytes,
        sha256: input.sha256,
        clientCreatedAt: log.clientCreatedAt,
      });
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
        throw appError('RECORDING_ALREADY_EXISTS');
      }
      throw err;
    }

    const signed = await this.storage.createUploadUrl(storageKey, {
      ttlSeconds: UPLOAD_TTL_SECONDS,
      contentType: input.mimeType,
      maxBytes,
    });

    return {
      recordingId,
      uploadUrl: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
    };
  }

  async completeUpload(
    actor: AuthUser,
    recordingId: string,
    meta: RequestMeta,
  ): Promise<RecordingSummary> {
    const rec = await this.repo.findByIdWithOwnership(recordingId);
    if (!rec) {
      throw notFound('Recording not found');
    }

    if (actor.accessLevel > AccessLevel.ADMINISTRATOR && rec.healthWorkerId !== actor.id) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }

    if (rec.uploadStatus === RecordingUploadStatus.UPLOADED) {
      return toRecordingSummary(rec);
    }

    const head = await this.storage.headObject(rec.storageKey);
    if (!head) {
      throw appError('RECORDING_NOT_UPLOADED');
    }

    const expectedSize = Number(rec.sizeBytes);
    const actualSha = (head.sha256 ?? '').toLowerCase();
    const expectedSha = rec.sha256.toLowerCase();

    if (head.sizeBytes !== expectedSize || actualSha !== expectedSha) {
      await this.repo.updateUploadStatus(recordingId, RecordingUploadStatus.FAILED, null);
      throw appError('RECORDING_VERIFICATION_FAILED');
    }

    if ('rootDir' in this.storage && typeof this.storage.rootDir === 'string') {
      const localPath = resolveKeyWithinRoot(this.storage.rootDir, rec.storageKey);
      const kindName =
        RecordingKindToName[rec.kind as keyof typeof RecordingKindToName] ?? 'voice';
      const normPromise = normalizeMediaFileInPlace(localPath, kindName)
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          RecordingsService.inFlightNormalizations.delete(recordingId);
        });
      RecordingsService.inFlightNormalizations.set(recordingId, normPromise);
    }

    const updated = await this.repo.updateUploadStatus(
      recordingId,
      RecordingUploadStatus.UPLOADED,
      new Date(),
    );
    if (!updated) {
      throw notFound('Recording not found');
    }

    await this.audit.log({
      actorUserId: actor.id,
      action: 'recording.uploaded',
      entityType: 'recording',
      entityId: recordingId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        patientLogId: rec.patientLogId,
        kind: rec.kind,
        sizeBytes: expectedSize,
      },
    });

    return toRecordingSummary(updated);
  }

  async getPlaybackUrl(
    actor: AuthUser,
    recordingId: string,
    meta: RequestMeta,
  ): Promise<PlaybackUrlData> {
    const rec = await this.repo.findByIdWithOwnership(recordingId);
    if (!rec) {
      throw notFound('Recording not found');
    }

    if (
      actor.accessLevel > AccessLevel.ADMINISTRATOR &&
      rec.healthWorkerId !== actor.id &&
      rec.assignedWorkerId !== actor.id
    ) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }

    if (rec.uploadStatus !== RecordingUploadStatus.UPLOADED) {
      throw appError('RECORDING_NOT_UPLOADED');
    }

    const pendingNorm = RecordingsService.inFlightNormalizations.get(recordingId);
    if (pendingNorm) {
      await pendingNorm;
    }

    if (
      rec.kind === RecordingKind.VIDEO &&
      'rootDir' in this.storage &&
      typeof this.storage.rootDir === 'string'
    ) {
      const localPath = resolveKeyWithinRoot(this.storage.rootDir, rec.storageKey);
      const probe = await probeMediaFile(localPath);
      if (probe && probe.videoCodec !== 'h264') {
        await normalizeMediaFileInPlace(localPath, 'video');
      }
    }

    const signed = await this.storage.createDownloadUrl(rec.storageKey, {
      ttlSeconds: PLAYBACK_TTL_SECONDS,
    });

    await this.audit.log({
      actorUserId: actor.id,
      action: 'recording.playback_url.issued',
      entityType: 'recording',
      entityId: recordingId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      recordingId: rec.id,
      playbackUrl: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
      mimeType: rec.mimeType,
      durationMs: rec.durationMs,
    };
  }
}
