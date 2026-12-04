import {
  createPatientLogRequestSchema,
  NOTES_MAX_LENGTH,
  type CreatePatientLogRequest,
  type LocationInput,
} from '@healthcare/contracts';
import { todayYyyyMmDd } from '@/utils/format';

export interface PatientLogFormInput {
  id: string;
  patientId: string;
  notes: string;
  spo2Text: string;
  bpSystolicText: string;
  bpDiastolicText: string;
  heartRateText: string;
  bloodGlucoseText: string;
  isUrgent: boolean;
  followUpRequired: boolean;
  followUpDate: string;
  location: LocationInput;
  clientCreatedAt: string;
}

export type PatientLogField =
  | 'notes'
  | 'spo2Text'
  | 'bpSystolicText'
  | 'bpDiastolicText'
  | 'heartRateText'
  | 'bloodGlucoseText'
  | 'followUpDate'
  | 'location';

export type PatientLogErrors = Partial<Record<PatientLogField, string>>;

function parseOptionalNumber(
  raw: string,
): { ok: true; value: number | null } | { ok: false; value: null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { ok: false, value: null };
  }
  return { ok: true, value: parsed };
}

const PATH_TO_FIELD: Record<string, PatientLogField> = {
  notes: 'notes',
  spo2Percent: 'spo2Text',
  bpSystolicMmHg: 'bpSystolicText',
  bpDiastolicMmHg: 'bpDiastolicText',
  heartRateBpm: 'heartRateText',
  bloodGlucoseMmolL: 'bloodGlucoseText',
  followUpDate: 'followUpDate',
  location: 'location',
};

export function validateAndBuildPatientLog(input: PatientLogFormInput): {
  errors: PatientLogErrors;
  payload: CreatePatientLogRequest | null;
} {
  const errors: PatientLogErrors = {};

  const spo2 = parseOptionalNumber(input.spo2Text);
  if (!spo2.ok) errors.spo2Text = 'Enter a valid SpO₂ percentage';

  const systolic = parseOptionalNumber(input.bpSystolicText);
  if (!systolic.ok) errors.bpSystolicText = 'Enter a valid systolic pressure';

  const diastolic = parseOptionalNumber(input.bpDiastolicText);
  if (!diastolic.ok) errors.bpDiastolicText = 'Enter a valid diastolic pressure';

  const hr = parseOptionalNumber(input.heartRateText);
  if (!hr.ok) errors.heartRateText = 'Enter a valid heart rate';

  const glucose = parseOptionalNumber(input.bloodGlucoseText);
  if (!glucose.ok) errors.bloodGlucoseText = 'Enter a valid blood glucose reading';

  if (input.notes.trim().length > NOTES_MAX_LENGTH) {
    errors.notes = `Notes must be ${NOTES_MAX_LENGTH} characters or fewer`;
  }

  if (input.followUpRequired && /^\d{4}-\d{2}-\d{2}$/.test(input.followUpDate.trim())) {
    if (input.followUpDate.trim() < todayYyyyMmDd()) {
      errors.followUpDate = 'Follow-up date cannot be before today';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, payload: null };
  }

  const candidate = {
    id: input.id,
    patientId: input.patientId,
    clientCreatedAt: input.clientCreatedAt,
    notes: input.notes.trim().length > 0 ? input.notes.trim() : null,
    spo2Percent: spo2.value,
    bpSystolicMmHg: systolic.value,
    bpDiastolicMmHg: diastolic.value,
    heartRateBpm: hr.value,
    bloodGlucoseMmolL: glucose.value,
    isUrgent: input.isUrgent,
    followUpRequired: input.followUpRequired,
    followUpDate: input.followUpRequired ? input.followUpDate.trim() || null : null,
    location: input.location,
  };

  const result = createPatientLogRequestSchema.safeParse(candidate);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const rootKey = String(issue.path[0] ?? '');
      const field = PATH_TO_FIELD[rootKey];
      if (field && !errors[field]) {
        errors[field] = issue.message;
      }
    }
    return { errors, payload: null };
  }

  return { errors: {}, payload: result.data };
}
