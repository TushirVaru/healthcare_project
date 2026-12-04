import 'package:intl/intl.dart';
import '../models/models.dart';

final DateFormat _shortFormatter = DateFormat('MMM d, HH:mm');
final DateFormat _fullFormatter = DateFormat('MMM d, yyyy, HH:mm:ss');

String formatDurationMmSs(int ms) {
  final totalSeconds = (ms / 1000).floor().clamp(0, 1 << 30);
  final minutes = totalSeconds ~/ 60;
  final seconds = totalSeconds % 60;
  return '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
}

String formatSecondsTotal(int ms) {
  final totalSeconds = (ms / 1000).floor().clamp(0, 1 << 30);
  return totalSeconds.toString().padLeft(2, '0');
}

String formatShortDateTime(String? iso) {
  if (iso == null || iso.isEmpty) return '—';
  final dt = DateTime.tryParse(iso)?.toLocal();
  if (dt == null) return '—';
  return _shortFormatter.format(dt);
}

String formatFullDateTime(String? iso) {
  if (iso == null || iso.isEmpty) return '—';
  final dt = DateTime.tryParse(iso)?.toLocal();
  if (dt == null) return '—';
  return _fullFormatter.format(dt);
}

String formatBytes(int bytes) {
  if (bytes < 1024) return '$bytes B';
  final kb = bytes / 1024;
  if (kb < 1024) return '${kb.toStringAsFixed(1)} KB';
  return '${(kb / 1024).toStringAsFixed(2)} MB';
}

String todayYyyyMmDd() {
  final now = DateTime.now();
  return '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
}

String daysAgoIsoStart(int daysAgo) {
  final nowUtc = DateTime.now().toUtc();
  final d = DateTime.utc(nowUtc.year, nowUtc.month, nowUtc.day)
      .subtract(Duration(days: daysAgo));
  return d.toIso8601String();
}

String? formatVitalsSummary(PatientLogDto log) {
  final parts = <String>[];
  if (log.spo2Percent != null) {
    parts.add('SpO₂ ${log.spo2Percent}%');
  }
  if (log.bpSystolicMmHg != null && log.bpDiastolicMmHg != null) {
    parts.add('BP ${log.bpSystolicMmHg}/${log.bpDiastolicMmHg} mmHg');
  }
  if (log.heartRateBpm != null) {
    parts.add('HR ${log.heartRateBpm} bpm');
  }
  if (log.bloodGlucoseMmolL != null) {
    parts.add('Glucose ${log.bloodGlucoseMmolL} mmol/L');
  }
  return parts.isEmpty ? null : parts.join(' · ');
}
