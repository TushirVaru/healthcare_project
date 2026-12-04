import {
  RecordingKindToName,
  type LocationStatusValue,
  type PatientLogDto,
  type PatientSexValue,
  type RecordingSummary,
  type RecordingUploadStatusValue,
} from '@healthcare/contracts';

export interface RecordingDbRow {
  id: string;
  patientLogId: string;
  kind: number;
  mimeType: string;
  durationMs: number;
  sizeBytes: number;
  uploadStatus: number;
  uploadedAt: Date | null;
  clientCreatedAt: Date;
}

export interface PatientLogDbRow {
  id: string;
  patientId: string;
  healthWorkerId: string;
  healthWorkerName?: string | null;
  patientFullName?: string | null;
  patientAgeYears?: number | null;
  patientSex?: number | null;
  notes: string | null;
  spo2Percent: number | null;
  bpSystolicMmHg: number | null;
  bpDiastolicMmHg: number | null;
  heartRateBpm: number | null;
  bloodGlucoseMmolL: number | null;
  isUrgent: boolean;
  followUpRequired: boolean;
  followUpDate: string | null;
  latitude: number | null;
  longitude: number | null;
  locationAccuracyM: number | null;
  locationCapturedAt: Date | null;
  locationStatus: number;
  locationIsMocked: boolean;
  locationAddress?: string | null;
  clientCreatedAt: Date;
  receivedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function toRecordingSummary(row: RecordingDbRow): RecordingSummary {
  const kind = RecordingKindToName[row.kind as keyof typeof RecordingKindToName] ?? 'voice';
  return {
    id: row.id,
    patientLogId: row.patientLogId,
    kind,
    mimeType: row.mimeType,
    durationMs: row.durationMs,
    sizeBytes: Number(row.sizeBytes),
    uploadStatus: row.uploadStatus as RecordingUploadStatusValue,
    uploadedAt: row.uploadedAt ? row.uploadedAt.toISOString() : null,
    clientCreatedAt: row.clientCreatedAt.toISOString(),
  };
}

export function toPatientLogDto(row: PatientLogDbRow, recordings: RecordingDbRow[]): PatientLogDto {
  return {
    id: row.id,
    patientId: row.patientId,
    healthWorkerId: row.healthWorkerId,
    ...(row.healthWorkerName !== undefined ? { healthWorkerName: row.healthWorkerName } : {}),
    ...(row.patientFullName !== undefined &&
    row.patientFullName !== null &&
    row.patientAgeYears !== undefined &&
    row.patientAgeYears !== null &&
    row.patientSex !== undefined &&
    row.patientSex !== null
      ? {
          patient: {
            id: row.patientId,
            fullName: row.patientFullName,
            ageYears: row.patientAgeYears,
            sex: row.patientSex as PatientSexValue,
          },
        }
      : {}),
    notes: row.notes,
    spo2Percent: row.spo2Percent,
    bpSystolicMmHg: row.bpSystolicMmHg,
    bpDiastolicMmHg: row.bpDiastolicMmHg,
    heartRateBpm: row.heartRateBpm,
    bloodGlucoseMmolL: row.bloodGlucoseMmolL === null ? null : Number(row.bloodGlucoseMmolL),
    isUrgent: row.isUrgent,
    followUpRequired: row.followUpRequired,
    followUpDate: row.followUpDate,
    latitude: row.latitude,
    longitude: row.longitude,
    locationAccuracyM: row.locationAccuracyM,
    locationCapturedAt: row.locationCapturedAt ? row.locationCapturedAt.toISOString() : null,
    locationStatus: row.locationStatus as LocationStatusValue,
    locationIsMocked: row.locationIsMocked,
    locationAddress: row.locationAddress ?? null,
    clientCreatedAt: row.clientCreatedAt.toISOString(),
    receivedAt: row.receivedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    recordings: recordings.map(toRecordingSummary),
  };
}
