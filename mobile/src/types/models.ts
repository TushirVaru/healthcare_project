export type {
  AdminPatientListQuery,
  AdminSummaryData,
  AssignPatientsRequest,
  AssignmentResultData,
  AuthSessionData,
  ChangePasswordRequest,
  CreatePatientLogRequest,
  CreateUploadUrlRequest,
  CreateWorkerData,
  CreateWorkerRequest,
  GeoJsonFeatureCollection,
  LocationInput,
  PageMeta,
  PatientDto,
  PatientFiltersData,
  PatientLogDto,
  PatientReportData,
  PlaybackUrlData,
  RecordingSummary,
  UnassignPatientsRequest,
  UploadUrlData,
  UserProfile,
  WorkerLeaderboardRow,
  WorkerStatsData,
  WorkerStatus,
  WorkerSummary,
} from '@healthcare/contracts';

export type SyncProgressStage = 'saving_log' | 'uploading_voice' | 'uploading_video';

export interface LocalRecordingUploadState {
  recordingId?: string;
  localUri: string;
  durationMs: number;
  sizeBytes: number;
  sha256?: string;
  mimeType: string;
  status: 'pending' | 'uploading' | 'uploaded' | 'failed';
  errorMessage?: string;
}
