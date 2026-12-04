import { Platform } from 'react-native';
import { File, UploadType } from 'expo-file-system';
import {
  getErrorMessage,
  VIDEO_MAX_BYTES,
  VOICE_MAX_BYTES,
  type RecordingSummary,
  type UploadUrlData,
} from '@healthcare/contracts';
import { ApiError, apiRequest } from '@/api/client';
import { sha256File } from '@/utils/sha256';
import { clearPendingUpload, savePendingUpload } from './pendingUploads';
import { deleteRecording } from './storage';

export interface UploadRecordingParams {
  logId: string;
  kind: 'voice' | 'video';
  localUri: string;
  durationMs: number;
  mimeType: string;
}

export async function uploadRecordingFile(
  params: UploadRecordingParams,
): Promise<RecordingSummary> {
  const { logId, kind, localUri, durationMs, mimeType } = params;
  const maxBytes = kind === 'voice' ? VOICE_MAX_BYTES : VIDEO_MAX_BYTES;

  const file = new File(localUri);
  const preSize = file.exists ? file.size : 0;

  await savePendingUpload({
    logId,
    kind,
    localUri,
    durationMs,
    sizeBytes: preSize,
    mimeType,
  });

  if (preSize <= 0) {
    const err = new ApiError({
      code: 'BAD_REQUEST',
      message: 'Local recording file could not be read.',
      status: 400,
    });
    await savePendingUpload({
      logId,
      kind,
      localUri,
      durationMs,
      sizeBytes: preSize,
      mimeType,
      lastError: err.message,
    });
    throw err;
  }

  if (preSize > maxBytes) {
    const err = new ApiError({
      code: 'RECORDING_TOO_LARGE',
      message: getErrorMessage('RECORDING_TOO_LARGE'),
      status: 413,
    });
    await savePendingUpload({
      logId,
      kind,
      localUri,
      durationMs,
      sizeBytes: preSize,
      mimeType,
      lastError: err.message,
    });
    throw err;
  }

  try {
    const { sha256, sizeBytes } = await sha256File(localUri);

    const { recordingId, uploadUrl } = await apiRequest<UploadUrlData>('/recordings/upload-url', {
      method: 'POST',
      body: {
        logId,
        kind,
        sizeBytes,
        sha256,
        durationMs: Math.max(1, Math.round(durationMs)),
        mimeType,
      },
    });

    if (Platform.OS === 'web') {
      const buffer = await file.arrayBuffer();
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: buffer,
      });
      if (!putRes.ok) {
        throw new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Upload failed. You can retry from this screen or log detail.',
          status: putRes.status,
        });
      }
    } else {
      const putRes = await file.upload(uploadUrl, {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers: { 'Content-Type': mimeType },
        mimeType,
      });
      if (putRes.status < 200 || putRes.status >= 300) {
        throw new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Upload failed. You can retry from this screen or log detail.',
          status: putRes.status,
        });
      }
    }

    const completed = await apiRequest<RecordingSummary>(`/recordings/${recordingId}/complete`, {
      method: 'POST',
    });

    await clearPendingUpload(logId, kind);
    deleteRecording(localUri);
    return completed;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Upload failed. Local recording is preserved.';
    await savePendingUpload({
      logId,
      kind,
      localUri,
      durationMs,
      sizeBytes: preSize,
      mimeType,
      lastError: message,
    });
    throw err;
  }
}
