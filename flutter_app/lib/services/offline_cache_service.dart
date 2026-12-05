import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';

class OfflineCacheService {
  OfflineCacheService._();

  static final OfflineCacheService instance = OfflineCacheService._();
  static const String _prefix = 'offline_cache_v1_';
  static const int maxRecentRecords = 30;

  Future<void> saveJson(String key, Object value) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('$_prefix$key', jsonEncode(value));
    } catch (_) {}
  }

  Future<dynamic> loadJson(String key) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString('$_prefix$key');
      if (raw == null || raw.isEmpty) return null;
      return jsonDecode(raw);
    } catch (_) {
      return null;
    }
  }

  Future<void> cachePatients(String key, List<PatientDto> patients) async {
    await saveJson(
      key,
      patients
          .map((p) => {
                'id': p.id,
                'fullName': p.fullName,
                'ageYears': p.ageYears,
                'sex': p.sex,
                'phone': p.phone,
                'addressLine': p.addressLine,
                'locality': p.locality,
                'city': p.city,
                'postalCode': p.postalCode,
                'assignedWorkerId': p.assignedWorkerId,
                'assignedWorker': p.assignedWorker != null
                    ? {
                        'id': p.assignedWorker!.id,
                        'fullName': p.assignedWorker!.fullName,
                        'phone': p.assignedWorker!.phone,
                        'isActive': p.assignedWorker!.isActive,
                      }
                    : null,
                'lastLogAt': p.lastLogAt,
                'createdAt': p.createdAt,
                'updatedAt': p.updatedAt,
              })
          .toList(),
    );
  }

  Future<List<PatientDto>?> loadCachedPatients(String key) async {
    final raw = await loadJson(key);
    if (raw is! List) return null;
    return raw
        .map((e) => PatientDto.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<void> cachePatient(PatientDto p) async {
    await saveJson('patient_${p.id}', {
      'id': p.id,
      'fullName': p.fullName,
      'ageYears': p.ageYears,
      'sex': p.sex,
      'phone': p.phone,
      'addressLine': p.addressLine,
      'locality': p.locality,
      'city': p.city,
      'postalCode': p.postalCode,
      'assignedWorkerId': p.assignedWorkerId,
      'assignedWorker': p.assignedWorker != null
          ? {
              'id': p.assignedWorker!.id,
              'fullName': p.assignedWorker!.fullName,
              'phone': p.assignedWorker!.phone,
              'isActive': p.assignedWorker!.isActive,
            }
          : null,
      'lastLogAt': p.lastLogAt,
      'createdAt': p.createdAt,
      'updatedAt': p.updatedAt,
    });
  }

  Future<PatientDto?> loadCachedPatient(String patientId) async {
    final raw = await loadJson('patient_$patientId');
    if (raw is! Map) return null;
    return PatientDto.fromJson(Map<String, dynamic>.from(raw));
  }

  Map<String, dynamic> _logToJson(PatientLogDto l) => {
        'id': l.id,
        'patientId': l.patientId,
        'healthWorkerId': l.healthWorkerId,
        'healthWorkerName': l.healthWorkerName,
        if (l.patient != null)
          'patient': {
            'id': l.patient!.id,
            'fullName': l.patient!.fullName,
            'ageYears': l.patient!.ageYears,
            'sex': l.patient!.sex,
          },
        'notes': l.notes,
        'spo2Percent': l.spo2Percent,
        'bpSystolicMmHg': l.bpSystolicMmHg,
        'bpDiastolicMmHg': l.bpDiastolicMmHg,
        'heartRateBpm': l.heartRateBpm,
        'bloodGlucoseMmolL': l.bloodGlucoseMmolL,
        'isUrgent': l.isUrgent,
        'followUpRequired': l.followUpRequired,
        'followUpDate': l.followUpDate,
        'latitude': l.latitude,
        'longitude': l.longitude,
        'locationAccuracyM': l.locationAccuracyM,
        'locationCapturedAt': l.locationCapturedAt,
        'locationStatus': l.locationStatus,
        'locationIsMocked': l.locationIsMocked,
        'locationAddress': l.locationAddress,
        'clientCreatedAt': l.clientCreatedAt,
        'receivedAt': l.receivedAt,
        'createdAt': l.createdAt,
        'updatedAt': l.updatedAt,
        'recordings': l.recordings
            .map((r) => {
                  'id': r.id,
                  'patientLogId': r.patientLogId,
                  'kind': r.kind,
                  'mimeType': r.mimeType,
                  'durationMs': r.durationMs,
                  'sizeBytes': r.sizeBytes,
                  'uploadStatus': r.uploadStatus,
                  'uploadedAt': r.uploadedAt,
                  'clientCreatedAt': r.clientCreatedAt,
                })
            .toList(),
      };

  Future<void> cacheRecentLogs(List<PatientLogDto> logs) async {
    if (logs.isEmpty) return;
    final existing = await loadRecentLogs() ?? [];
    final byId = <String, PatientLogDto>{
      for (final l in existing) l.id: l,
      for (final l in logs) l.id: l,
    };
    final merged = byId.values.toList()
      ..sort((a, b) => b.clientCreatedAt.compareTo(a.clientCreatedAt));
    final trimmed = merged.take(maxRecentRecords).toList();
    await saveJson(
      'recent_logs',
      trimmed.map(_logToJson).toList(),
    );
  }

  Future<List<PatientLogDto>?> loadRecentLogs() async {
    final raw = await loadJson('recent_logs');
    if (raw is! List) return null;
    return raw
        .map((e) => PatientLogDto.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<PatientLogDto?> loadCachedLogById(String logId) async {
    final recent = await loadRecentLogs();
    if (recent != null) {
      final hit = recent.where((l) => l.id == logId).firstOrNull;
      if (hit != null) return hit;
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      final prefix = '${_prefix}patient_logs_';
      for (final key in prefs.getKeys()) {
        if (!key.startsWith(prefix)) continue;
        final raw = prefs.getString(key);
        if (raw == null || raw.isEmpty) continue;
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          for (final item in decoded) {
            if (item is Map && item['id'] == logId) {
              return PatientLogDto.fromJson(Map<String, dynamic>.from(item));
            }
          }
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> cachePatientLogs(
      String patientId, List<PatientLogDto> logs) async {
    await saveJson(
      'patient_logs_$patientId',
      logs.map(_logToJson).toList(),
    );
    await cacheRecentLogs(logs);
  }

  Future<List<PatientLogDto>?> loadCachedPatientLogs(String patientId) async {
    final raw = await loadJson('patient_logs_$patientId');
    if (raw is! List) return null;
    return raw
        .map((e) => PatientLogDto.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<void> appendOfflineLogToCache(
    String patientId,
    Map<String, dynamic> payload,
  ) async {
    final existing = await loadCachedPatientLogs(patientId) ?? [];
    final loc = (payload['location'] as Map?) ?? {};
    final nowIso =
        payload['clientCreatedAt'] as String? ?? DateTime.now().toUtc().toIso8601String();

    final dto = PatientLogDto(
      id: payload['id'] as String,
      patientId: patientId,
      healthWorkerId: 'offline',
      notes: payload['notes'] as String?,
      spo2Percent: (payload['spo2Percent'] as num?)?.toInt(),
      bpSystolicMmHg: (payload['bpSystolicMmHg'] as num?)?.toInt(),
      bpDiastolicMmHg: (payload['bpDiastolicMmHg'] as num?)?.toInt(),
      heartRateBpm: (payload['heartRateBpm'] as num?)?.toInt(),
      bloodGlucoseMmolL: (payload['bloodGlucoseMmolL'] as num?)?.toDouble(),
      isUrgent: payload['isUrgent'] as bool? ?? false,
      followUpRequired: payload['followUpRequired'] as bool? ?? false,
      followUpDate: payload['followUpDate'] as String?,
      latitude: (loc['latitude'] as num?)?.toDouble(),
      longitude: (loc['longitude'] as num?)?.toDouble(),
      locationAccuracyM: (loc['accuracyM'] as num?)?.toDouble(),
      locationCapturedAt: loc['capturedAt'] as String?,
      locationStatus: (loc['status'] as num?)?.toInt() ?? 2,
      locationIsMocked: loc['isMocked'] as bool? ?? false,
      locationAddress: loc['address'] as String?,
      clientCreatedAt: nowIso,
      receivedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordings: const [],
    );

    await cachePatientLogs(patientId, [dto, ...existing]);
  }
}
