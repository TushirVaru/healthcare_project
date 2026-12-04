import type { PatientLogDto } from '@/types/models';

export function formatVitalsSummary(log: PatientLogDto): string | null {
  const parts: string[] = [];

  if (log.spo2Percent !== null && log.spo2Percent !== undefined) {
    parts.push(`SpO₂ ${log.spo2Percent}%`);
  }
  if (
    log.bpSystolicMmHg !== null &&
    log.bpSystolicMmHg !== undefined &&
    log.bpDiastolicMmHg !== null &&
    log.bpDiastolicMmHg !== undefined
  ) {
    parts.push(`BP ${log.bpSystolicMmHg}/${log.bpDiastolicMmHg} mmHg`);
  }
  if (log.heartRateBpm !== null && log.heartRateBpm !== undefined) {
    parts.push(`HR ${log.heartRateBpm} bpm`);
  }
  if (log.bloodGlucoseMmolL !== null && log.bloodGlucoseMmolL !== undefined) {
    parts.push(`Glucose ${log.bloodGlucoseMmolL} mmol/L`);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}
