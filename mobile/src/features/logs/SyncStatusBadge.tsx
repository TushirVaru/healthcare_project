import React from 'react';
import { RecordingUploadStatus, type RecordingUploadStatusValue } from '@healthcare/contracts';
import { Badge, type BadgeVariant } from '@/components/ui';

const VARIANT_MAP: Record<RecordingUploadStatusValue, BadgeVariant> = {
  [RecordingUploadStatus.PENDING]: 'warning',
  [RecordingUploadStatus.UPLOADED]: 'success',
  [RecordingUploadStatus.FAILED]: 'danger',
};

const LABEL_MAP: Record<RecordingUploadStatusValue, string> = {
  [RecordingUploadStatus.PENDING]: 'Pending upload',
  [RecordingUploadStatus.UPLOADED]: 'Uploaded',
  [RecordingUploadStatus.FAILED]: 'Upload failed',
};

export function UploadStatusBadge({ status }: { status: RecordingUploadStatusValue }) {
  return <Badge label={LABEL_MAP[status]} variant={VARIANT_MAP[status]} />;
}

export const SyncStatusBadge = UploadStatusBadge;
