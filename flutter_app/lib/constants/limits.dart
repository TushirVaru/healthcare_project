class AppLimits {
  AppLimits._();

  static const int ageMinYears = 0;
  static const int ageMaxYears = 130;

  static const int spo2Min = 0;
  static const int spo2Max = 100;

  static const int bpSystolicMin = 50;
  static const int bpSystolicMax = 300;
  static const int bpDiastolicMin = 30;
  static const int bpDiastolicMax = 200;

  static const int heartRateMin = 20;
  static const int heartRateMax = 300;

  static const double bloodGlucoseMin = 0.5;
  static const double bloodGlucoseMax = 50.0;

  static const int notesMaxLength = 1000;
  static const int fullNameMaxLength = 150;

  static const int voiceMaxMs = 900000; // 15 minutes
  static const int voiceWarningMs = 780000; // 13 minutes

  static const int videoMaxMs = 20000; // 20 seconds
  static const int videoWarningMs = 15000; // 15 seconds

  static const int voiceMaxBytes = 10 * 1024 * 1024; // 10 MB
  static const int videoMaxBytes = 50 * 1024 * 1024; // 50 MB

  static const int passwordMinLength = 8;
  static const int passwordMaxLength = 128;

  static const int defaultPage = 1;
  static const int defaultPageSize = 25;
  static const int maxPageSize = 100;
}

class RecordingLimits {
  RecordingLimits._();

  static const int voiceWarningMs = AppLimits.voiceWarningMs;
  static const int voiceHardLimitMs = AppLimits.voiceMaxMs;
  static const int videoWarningMs = AppLimits.videoWarningMs;
  static const int videoHardLimitMs = AppLimits.videoMaxMs;
}
