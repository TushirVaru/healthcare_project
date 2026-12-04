class PageMeta {
  final int page;
  final int pageSize;
  final int total;

  const PageMeta({
    required this.page,
    required this.pageSize,
    required this.total,
  });

  factory PageMeta.fromJson(Map<String, dynamic> json) {
    return PageMeta(
      page: (json['page'] as num?)?.toInt() ?? 1,
      pageSize: (json['pageSize'] as num?)?.toInt() ?? 25,
      total: (json['total'] as num?)?.toInt() ?? 0,
    );
  }
}

class UserProfile {
  final String id;
  final String fullName;
  final String phone;
  final String? email;
  final int accessLevel;
  final String accessTitle;
  final bool isActive;
  final bool mustChangePassword;
  final String? managerId;
  final String? lastLoginAt;
  final String createdAt;

  const UserProfile({
    required this.id,
    required this.fullName,
    required this.phone,
    this.email,
    required this.accessLevel,
    required this.accessTitle,
    required this.isActive,
    required this.mustChangePassword,
    this.managerId,
    this.lastLoginAt,
    required this.createdAt,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      email: json['email'] as String?,
      accessLevel: (json['accessLevel'] as num).toInt(),
      accessTitle: json['accessTitle'] as String,
      isActive: json['isActive'] as bool? ?? true,
      mustChangePassword: json['mustChangePassword'] as bool? ?? false,
      managerId: json['managerId'] as String?,
      lastLoginAt: json['lastLoginAt'] as String?,
      createdAt: json['createdAt'] as String,
    );
  }
}

class AuthSessionData {
  final String accessToken;
  final String refreshToken;
  final int expiresInSeconds;
  final UserProfile user;

  const AuthSessionData({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresInSeconds,
    required this.user,
  });

  factory AuthSessionData.fromJson(Map<String, dynamic> json) {
    return AuthSessionData(
      accessToken: json['accessToken'] as String,
      refreshToken: json['refreshToken'] as String,
      expiresInSeconds: (json['expiresInSeconds'] as num).toInt(),
      user: UserProfile.fromJson(json['user'] as Map<String, dynamic>),
    );
  }
}

class AssignedWorkerSummary {
  final String id;
  final String fullName;
  final String phone;
  final bool isActive;

  const AssignedWorkerSummary({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.isActive,
  });

  factory AssignedWorkerSummary.fromJson(Map<String, dynamic> json) {
    return AssignedWorkerSummary(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      isActive: json['isActive'] as bool? ?? true,
    );
  }
}

class PatientDto {
  final String id;
  final String fullName;
  final int ageYears;
  final int sex;
  final String? phone;
  final String addressLine;
  final String locality;
  final String city;
  final String postalCode;
  final String? assignedWorkerId;
  final AssignedWorkerSummary? assignedWorker;
  final String? lastLogAt;
  final String createdAt;
  final String updatedAt;

  const PatientDto({
    required this.id,
    required this.fullName,
    required this.ageYears,
    required this.sex,
    this.phone,
    required this.addressLine,
    required this.locality,
    required this.city,
    required this.postalCode,
    this.assignedWorkerId,
    this.assignedWorker,
    this.lastLogAt,
    required this.createdAt,
    required this.updatedAt,
  });

  factory PatientDto.fromJson(Map<String, dynamic> json) {
    return PatientDto(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      ageYears: (json['ageYears'] as num).toInt(),
      sex: (json['sex'] as num).toInt(),
      phone: json['phone'] as String?,
      addressLine: json['addressLine'] as String,
      locality: json['locality'] as String,
      city: json['city'] as String,
      postalCode: json['postalCode'] as String,
      assignedWorkerId: json['assignedWorkerId'] as String?,
      assignedWorker: json['assignedWorker'] != null
          ? AssignedWorkerSummary.fromJson(
              json['assignedWorker'] as Map<String, dynamic>,
            )
          : null,
      lastLogAt: json['lastLogAt'] as String?,
      createdAt: json['createdAt'] as String,
      updatedAt: json['updatedAt'] as String,
    );
  }
}

class PatientFiltersData {
  final List<String> localities;
  final List<String> cities;
  final List<String> postalCodes;

  const PatientFiltersData({
    this.localities = const [],
    this.cities = const [],
    this.postalCodes = const [],
  });

  factory PatientFiltersData.fromJson(Map<String, dynamic> json) {
    return PatientFiltersData(
      localities: (json['localities'] as List<dynamic>? ?? [])
          .map((e) => e as String)
          .toList(),
      cities: (json['cities'] as List<dynamic>? ?? [])
          .map((e) => e as String)
          .toList(),
      postalCodes: (json['postalCodes'] as List<dynamic>? ?? [])
          .map((e) => e as String)
          .toList(),
    );
  }
}

class RecordingSummary {
  final String id;
  final String patientLogId;
  final String kind; // 'voice' | 'video'
  final String mimeType;
  final int durationMs;
  final int sizeBytes;
  final int uploadStatus;
  final String? uploadedAt;
  final String clientCreatedAt;

  const RecordingSummary({
    required this.id,
    required this.patientLogId,
    required this.kind,
    required this.mimeType,
    required this.durationMs,
    required this.sizeBytes,
    required this.uploadStatus,
    this.uploadedAt,
    required this.clientCreatedAt,
  });

  factory RecordingSummary.fromJson(Map<String, dynamic> json) {
    return RecordingSummary(
      id: json['id'] as String,
      patientLogId: json['patientLogId'] as String,
      kind: json['kind'] as String,
      mimeType: json['mimeType'] as String,
      durationMs: (json['durationMs'] as num).toInt(),
      sizeBytes: (json['sizeBytes'] as num).toInt(),
      uploadStatus: (json['uploadStatus'] as num).toInt(),
      uploadedAt: json['uploadedAt'] as String?,
      clientCreatedAt: json['clientCreatedAt'] as String,
    );
  }
}

class LogPatientSummary {
  final String id;
  final String fullName;
  final int ageYears;
  final int sex;

  const LogPatientSummary({
    required this.id,
    required this.fullName,
    required this.ageYears,
    required this.sex,
  });

  factory LogPatientSummary.fromJson(Map<String, dynamic> json) {
    return LogPatientSummary(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      ageYears: (json['ageYears'] as num).toInt(),
      sex: (json['sex'] as num).toInt(),
    );
  }
}

class PatientLogDto {
  final String id;
  final String patientId;
  final String healthWorkerId;
  final String? healthWorkerName;
  final LogPatientSummary? patient;
  final String? notes;
  final int? spo2Percent;
  final int? bpSystolicMmHg;
  final int? bpDiastolicMmHg;
  final int? heartRateBpm;
  final double? bloodGlucoseMmolL;
  final bool isUrgent;
  final bool followUpRequired;
  final String? followUpDate;
  final double? latitude;
  final double? longitude;
  final double? locationAccuracyM;
  final String? locationCapturedAt;
  final int locationStatus;
  final bool locationIsMocked;
  final String? locationAddress;
  final String clientCreatedAt;
  final String receivedAt;
  final String createdAt;
  final String updatedAt;
  final List<RecordingSummary> recordings;

  const PatientLogDto({
    required this.id,
    required this.patientId,
    required this.healthWorkerId,
    this.healthWorkerName,
    this.patient,
    this.notes,
    this.spo2Percent,
    this.bpSystolicMmHg,
    this.bpDiastolicMmHg,
    this.heartRateBpm,
    this.bloodGlucoseMmolL,
    required this.isUrgent,
    required this.followUpRequired,
    this.followUpDate,
    this.latitude,
    this.longitude,
    this.locationAccuracyM,
    this.locationCapturedAt,
    required this.locationStatus,
    required this.locationIsMocked,
    this.locationAddress,
    required this.clientCreatedAt,
    required this.receivedAt,
    required this.createdAt,
    required this.updatedAt,
    this.recordings = const [],
  });

  factory PatientLogDto.fromJson(Map<String, dynamic> json) {
    return PatientLogDto(
      id: json['id'] as String,
      patientId: json['patientId'] as String,
      healthWorkerId: json['healthWorkerId'] as String,
      healthWorkerName: json['healthWorkerName'] as String?,
      patient: json['patient'] != null
          ? LogPatientSummary.fromJson(json['patient'] as Map<String, dynamic>)
          : null,
      notes: json['notes'] as String?,
      spo2Percent: (json['spo2Percent'] as num?)?.toInt(),
      bpSystolicMmHg: (json['bpSystolicMmHg'] as num?)?.toInt(),
      bpDiastolicMmHg: (json['bpDiastolicMmHg'] as num?)?.toInt(),
      heartRateBpm: (json['heartRateBpm'] as num?)?.toInt(),
      bloodGlucoseMmolL: (json['bloodGlucoseMmolL'] as num?)?.toDouble(),
      isUrgent: json['isUrgent'] as bool? ?? false,
      followUpRequired: json['followUpRequired'] as bool? ?? false,
      followUpDate: json['followUpDate'] as String?,
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      locationAccuracyM: (json['locationAccuracyM'] as num?)?.toDouble(),
      locationCapturedAt: json['locationCapturedAt'] as String?,
      locationStatus: (json['locationStatus'] as num?)?.toInt() ?? 2,
      locationIsMocked: json['locationIsMocked'] as bool? ?? false,
      locationAddress: json['locationAddress'] as String?,
      clientCreatedAt: json['clientCreatedAt'] as String,
      receivedAt: json['receivedAt'] as String,
      createdAt: json['createdAt'] as String,
      updatedAt: json['updatedAt'] as String,
      recordings: (json['recordings'] as List<dynamic>? ?? [])
          .map((e) => RecordingSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class LocationInput {
  final double? latitude;
  final double? longitude;
  final double? accuracyM;
  final String? capturedAt;
  final int status;
  final bool isMocked;
  final String? address;

  const LocationInput({
    this.latitude,
    this.longitude,
    this.accuracyM,
    this.capturedAt,
    required this.status,
    this.isMocked = false,
    this.address,
  });

  Map<String, dynamic> toJson() {
    return {
      'latitude': latitude,
      'longitude': longitude,
      'accuracyM': accuracyM,
      'capturedAt': capturedAt,
      'status': status,
      'isMocked': isMocked,
      if (address != null && address!.isNotEmpty) 'address': address,
    };
  }
}

class PlaybackUrlData {
  final String recordingId;
  final String playbackUrl;
  final String expiresAt;
  final String mimeType;
  final int durationMs;

  const PlaybackUrlData({
    required this.recordingId,
    required this.playbackUrl,
    required this.expiresAt,
    required this.mimeType,
    required this.durationMs,
  });

  factory PlaybackUrlData.fromJson(Map<String, dynamic> json) {
    return PlaybackUrlData(
      recordingId: json['recordingId'] as String,
      playbackUrl: json['playbackUrl'] as String,
      expiresAt: json['expiresAt'] as String,
      mimeType: json['mimeType'] as String,
      durationMs: (json['durationMs'] as num).toInt(),
    );
  }
}

class UploadUrlData {
  final String recordingId;
  final String uploadUrl;
  final String expiresAt;

  const UploadUrlData({
    required this.recordingId,
    required this.uploadUrl,
    required this.expiresAt,
  });

  factory UploadUrlData.fromJson(Map<String, dynamic> json) {
    return UploadUrlData(
      recordingId: json['recordingId'] as String,
      uploadUrl: json['uploadUrl'] as String,
      expiresAt: json['expiresAt'] as String,
    );
  }
}

class GeoJsonLogFeature {
  final double latitude;
  final double longitude;
  final String id;
  final String patientId;
  final String patientName;
  final String? patientAddress;
  final String healthWorkerId;
  final String clientCreatedAt;
  final bool isUrgent;
  final bool followUpRequired;

  const GeoJsonLogFeature({
    required this.latitude,
    required this.longitude,
    required this.id,
    required this.patientId,
    required this.patientName,
    this.patientAddress,
    required this.healthWorkerId,
    required this.clientCreatedAt,
    required this.isUrgent,
    required this.followUpRequired,
  });

  factory GeoJsonLogFeature.fromJson(Map<String, dynamic> json) {
    final geometry = json['geometry'] as Map<String, dynamic>;
    final coords = geometry['coordinates'] as List<dynamic>;
    final props = json['properties'] as Map<String, dynamic>;
    return GeoJsonLogFeature(
      longitude: (coords[0] as num).toDouble(),
      latitude: (coords[1] as num).toDouble(),
      id: props['id'] as String,
      patientId: props['patientId'] as String,
      patientName: props['patientName'] as String,
      patientAddress: props['patientAddress'] as String?,
      healthWorkerId: props['healthWorkerId'] as String,
      clientCreatedAt: props['clientCreatedAt'] as String,
      isUrgent: props['isUrgent'] as bool? ?? false,
      followUpRequired: props['followUpRequired'] as bool? ?? false,
    );
  }
}

class DailyLogCount {
  final String date;
  final int count;

  const DailyLogCount({required this.date, required this.count});

  factory DailyLogCount.fromJson(Map<String, dynamic> json) {
    return DailyLogCount(
      date: json['date'] as String,
      count: (json['count'] as num).toInt(),
    );
  }
}

class WorkerStatsData {
  final int totalLogs;
  final int patientsSeen;
  final int activeDays;
  final num voiceCoveragePct;
  final num videoCoveragePct;
  final num goodLocationPct;
  final int urgentLogs;
  final int followUpsDue;
  final num? avgSpo2Percent;
  final num? avgBpSystolicMmHg;
  final num? avgBpDiastolicMmHg;
  final List<DailyLogCount> dailyLogs;

  const WorkerStatsData({
    required this.totalLogs,
    required this.patientsSeen,
    required this.activeDays,
    required this.voiceCoveragePct,
    required this.videoCoveragePct,
    required this.goodLocationPct,
    required this.urgentLogs,
    required this.followUpsDue,
    this.avgSpo2Percent,
    this.avgBpSystolicMmHg,
    this.avgBpDiastolicMmHg,
    this.dailyLogs = const [],
  });

  factory WorkerStatsData.fromJson(Map<String, dynamic> json) {
    return WorkerStatsData(
      totalLogs: (json['totalLogs'] as num).toInt(),
      patientsSeen: (json['patientsSeen'] as num).toInt(),
      activeDays: (json['activeDays'] as num).toInt(),
      voiceCoveragePct: json['voiceCoveragePct'] as num,
      videoCoveragePct: json['videoCoveragePct'] as num,
      goodLocationPct: json['goodLocationPct'] as num,
      urgentLogs: (json['urgentLogs'] as num).toInt(),
      followUpsDue: (json['followUpsDue'] as num).toInt(),
      avgSpo2Percent: json['avgSpo2Percent'] as num?,
      avgBpSystolicMmHg: json['avgBpSystolicMmHg'] as num?,
      avgBpDiastolicMmHg: json['avgBpDiastolicMmHg'] as num?,
      dailyLogs: (json['dailyLogs'] as List<dynamic>? ?? [])
          .map((e) => DailyLogCount.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class AdminSummaryData {
  final int totalLogs;
  final int totalPatients;
  final int assignedPatients;
  final int unassignedPatients;
  final int activeWorkers;
  final int urgentLogs;
  final int followUpsDue;
  final num voiceCoveragePct;
  final num videoCoveragePct;
  final num goodLocationPct;
  final List<DailyLogCount> dailyLogs;

  const AdminSummaryData({
    required this.totalLogs,
    required this.totalPatients,
    required this.assignedPatients,
    required this.unassignedPatients,
    required this.activeWorkers,
    required this.urgentLogs,
    required this.followUpsDue,
    required this.voiceCoveragePct,
    required this.videoCoveragePct,
    required this.goodLocationPct,
    this.dailyLogs = const [],
  });

  factory AdminSummaryData.fromJson(Map<String, dynamic> json) {
    return AdminSummaryData(
      totalLogs: (json['totalLogs'] as num).toInt(),
      totalPatients: (json['totalPatients'] as num).toInt(),
      assignedPatients: (json['assignedPatients'] as num).toInt(),
      unassignedPatients: (json['unassignedPatients'] as num).toInt(),
      activeWorkers: (json['activeWorkers'] as num).toInt(),
      urgentLogs: (json['urgentLogs'] as num).toInt(),
      followUpsDue: (json['followUpsDue'] as num).toInt(),
      voiceCoveragePct: json['voiceCoveragePct'] as num,
      videoCoveragePct: json['videoCoveragePct'] as num,
      goodLocationPct: json['goodLocationPct'] as num,
      dailyLogs: (json['dailyLogs'] as List<dynamic>? ?? [])
          .map((e) => DailyLogCount.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class WorkerLeaderboardRow {
  final String workerId;
  final String fullName;
  final String phone;
  final bool isActive;
  final int assignedPatients;
  final int totalLogs;
  final int patientsSeen;
  final num voiceCoveragePct;
  final num videoCoveragePct;
  final num goodLocationPct;
  final int urgentLogs;

  const WorkerLeaderboardRow({
    required this.workerId,
    required this.fullName,
    required this.phone,
    required this.isActive,
    required this.assignedPatients,
    required this.totalLogs,
    required this.patientsSeen,
    required this.voiceCoveragePct,
    required this.videoCoveragePct,
    required this.goodLocationPct,
    required this.urgentLogs,
  });

  factory WorkerLeaderboardRow.fromJson(Map<String, dynamic> json) {
    return WorkerLeaderboardRow(
      workerId: json['workerId'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      isActive: json['isActive'] as bool? ?? true,
      assignedPatients: (json['assignedPatients'] as num).toInt(),
      totalLogs: (json['totalLogs'] as num).toInt(),
      patientsSeen: (json['patientsSeen'] as num).toInt(),
      voiceCoveragePct: json['voiceCoveragePct'] as num,
      videoCoveragePct: json['videoCoveragePct'] as num,
      goodLocationPct: json['goodLocationPct'] as num,
      urgentLogs: (json['urgentLogs'] as num).toInt(),
    );
  }
}

class WorkerSummary {
  final String id;
  final String fullName;
  final String phone;
  final int accessLevel;
  final String accessTitle;
  final bool isActive;
  final String status; // 'active' | 'inactive'
  final bool mustChangePassword;
  final int assignedPatientCount;
  final int logCount;
  final String? lastLoginAt;
  final String createdAt;

  const WorkerSummary({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.accessLevel,
    required this.accessTitle,
    required this.isActive,
    required this.status,
    required this.mustChangePassword,
    required this.assignedPatientCount,
    required this.logCount,
    this.lastLoginAt,
    required this.createdAt,
  });

  factory WorkerSummary.fromJson(Map<String, dynamic> json) {
    return WorkerSummary(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      phone: json['phone'] as String,
      accessLevel: (json['accessLevel'] as num).toInt(),
      accessTitle: json['accessTitle'] as String,
      isActive: json['isActive'] as bool? ?? true,
      status: json['status'] as String? ?? 'active',
      mustChangePassword: json['mustChangePassword'] as bool? ?? false,
      assignedPatientCount: (json['assignedPatientCount'] as num).toInt(),
      logCount: (json['logCount'] as num).toInt(),
      lastLoginAt: json['lastLoginAt'] as String?,
      createdAt: json['createdAt'] as String,
    );
  }
}

class CreateWorkerData {
  final WorkerSummary worker;
  final String temporaryPassword;

  const CreateWorkerData({
    required this.worker,
    required this.temporaryPassword,
  });

  factory CreateWorkerData.fromJson(Map<String, dynamic> json) {
    return CreateWorkerData(
      worker: WorkerSummary.fromJson(json['worker'] as Map<String, dynamic>),
      temporaryPassword: json['temporaryPassword'] as String,
    );
  }
}

class AssignmentResultData {
  final int updatedCount;

  const AssignmentResultData({required this.updatedCount});

  factory AssignmentResultData.fromJson(Map<String, dynamic> json) {
    return AssignmentResultData(
      updatedCount: (json['updatedCount'] as num).toInt(),
    );
  }
}

class PatientReportData {
  final PatientDto patient;
  final List<PatientLogDto> logs;

  const PatientReportData({
    required this.patient,
    required this.logs,
  });

  factory PatientReportData.fromJson(Map<String, dynamic> json) {
    return PatientReportData(
      patient: PatientDto.fromJson(json['patient'] as Map<String, dynamic>),
      logs: (json['logs'] as List<dynamic>? ?? [])
          .map((e) => PatientLogDto.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class PatientRequestDto {
  final String id;
  final String requestedByWorkerId;
  final String? requestedByWorkerName;
  final String fullName;
  final int ageYears;
  final int sex;
  final String? phone;
  final String addressLine;
  final String locality;
  final String city;
  final String postalCode;
  final String status; // 'pending' | 'approved' | 'rejected'
  final String createdAt;

  const PatientRequestDto({
    required this.id,
    required this.requestedByWorkerId,
    this.requestedByWorkerName,
    required this.fullName,
    required this.ageYears,
    required this.sex,
    this.phone,
    required this.addressLine,
    required this.locality,
    required this.city,
    required this.postalCode,
    required this.status,
    required this.createdAt,
  });

  factory PatientRequestDto.fromJson(Map<String, dynamic> json) {
    return PatientRequestDto(
      id: json['id'] as String,
      requestedByWorkerId: json['requestedByWorkerId'] as String,
      requestedByWorkerName: json['requestedByWorkerName'] as String?,
      fullName: json['fullName'] as String,
      ageYears: (json['ageYears'] as num).toInt(),
      sex: (json['sex'] as num).toInt(),
      phone: json['phone'] as String?,
      addressLine: json['addressLine'] as String,
      locality: json['locality'] as String,
      city: json['city'] as String,
      postalCode: json['postalCode'] as String,
      status: json['status'] as String? ?? 'pending',
      createdAt: json['createdAt'] as String,
    );
  }
}
