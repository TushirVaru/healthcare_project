export const LocationStatus = {
  OK: 0,
  LOW_ACCURACY: 1,
  NO_FIX: 2,
  PERMISSION_DENIED: 3,
} as const;

export type LocationStatusValue = (typeof LocationStatus)[keyof typeof LocationStatus];

export const LocationStatusLabel: Record<LocationStatusValue, string> = {
  [LocationStatus.OK]: 'Good',
  [LocationStatus.LOW_ACCURACY]: 'Low accuracy',
  [LocationStatus.NO_FIX]: 'No fix',
  [LocationStatus.PERMISSION_DENIED]: 'Permission denied',
};

/** ISO/IEC 5218 representation of human sexes */
export const PatientSex = {
  NOT_KNOWN: 0,
  MALE: 1,
  FEMALE: 2,
  NOT_APPLICABLE: 9,
} as const;

export type PatientSexValue = (typeof PatientSex)[keyof typeof PatientSex];

export const PatientSexLabel: Record<PatientSexValue, string> = {
  [PatientSex.NOT_KNOWN]: 'Not known',
  [PatientSex.MALE]: 'Male',
  [PatientSex.FEMALE]: 'Female',
  [PatientSex.NOT_APPLICABLE]: 'Not applicable',
};

export const SyncStatus = {
  PENDING: 'pending',
  SYNCED: 'synced',
  FAILED: 'failed',
} as const;

export type SyncStatusValue = (typeof SyncStatus)[keyof typeof SyncStatus];

export const SyncStatusLabel: Record<SyncStatusValue, string> = {
  [SyncStatus.PENDING]: 'Pending',
  [SyncStatus.SYNCED]: 'Synced',
  [SyncStatus.FAILED]: 'Failed',
};

export const RecordingKind = {
  VOICE: 1,
  VIDEO: 2,
} as const;

export type RecordingKindValue = (typeof RecordingKind)[keyof typeof RecordingKind];

export type RecordingKindName = 'voice' | 'video';

export const RecordingKindToName: Record<RecordingKindValue, RecordingKindName> = {
  [RecordingKind.VOICE]: 'voice',
  [RecordingKind.VIDEO]: 'video',
};

export const RecordingNameToKind: Record<RecordingKindName, RecordingKindValue> = {
  voice: RecordingKind.VOICE,
  video: RecordingKind.VIDEO,
};

export const RecordingKindLabel: Record<RecordingKindValue, string> = {
  [RecordingKind.VOICE]: 'Voice note',
  [RecordingKind.VIDEO]: 'Video note',
};

export const RecordingUploadStatus = {
  PENDING: 0,
  UPLOADED: 1,
  FAILED: 2,
} as const;

export type RecordingUploadStatusValue =
  (typeof RecordingUploadStatus)[keyof typeof RecordingUploadStatus];

export const RecordingUploadStatusLabel: Record<RecordingUploadStatusValue, string> = {
  [RecordingUploadStatus.PENDING]: 'Pending upload',
  [RecordingUploadStatus.UPLOADED]: 'Uploaded',
  [RecordingUploadStatus.FAILED]: 'Verification failed',
};
