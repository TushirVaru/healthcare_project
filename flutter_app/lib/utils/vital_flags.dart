import '../models/models.dart';

/// Detects above-par / critical vital signs in a stored checkup log.
List<String> detectVitalRedFlags(PatientLogDto log) {
  final flags = <String>[];

  if (log.spo2Percent != null && log.spo2Percent! < 94) {
    flags.add('Low SpO₂ (${log.spo2Percent}%)');
  }

  if ((log.bpSystolicMmHg != null && log.bpSystolicMmHg! >= 140) ||
      (log.bpDiastolicMmHg != null && log.bpDiastolicMmHg! >= 90)) {
    final sys = log.bpSystolicMmHg?.toString() ?? '?';
    final dia = log.bpDiastolicMmHg?.toString() ?? '?';
    flags.add('High BP ($sys/$dia mmHg)');
  }

  if (log.heartRateBpm != null && log.heartRateBpm! > 100) {
    flags.add('High HR (${log.heartRateBpm} bpm)');
  } else if (log.heartRateBpm != null && log.heartRateBpm! < 50) {
    flags.add('Low HR (${log.heartRateBpm} bpm)');
  }

  if (log.bloodGlucoseMmolL != null && log.bloodGlucoseMmolL! >= 7.8) {
    flags.add('High Glucose (${log.bloodGlucoseMmolL} mmol/L)');
  } else if (log.bloodGlucoseMmolL != null && log.bloodGlucoseMmolL! < 3.9) {
    flags.add('Low Glucose (${log.bloodGlucoseMmolL} mmol/L)');
  }

  return flags;
}
