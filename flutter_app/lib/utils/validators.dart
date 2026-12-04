import '../constants/limits.dart';
import '../models/models.dart';
import 'format_utils.dart';

class PatientLogValidationResult {
  final Map<String, String> errors;
  final Map<String, dynamic>? payload;

  const PatientLogValidationResult({required this.errors, this.payload});
}

PatientLogValidationResult validateAndBuildPatientLog({
  required String id,
  required String patientId,
  required String notes,
  required String spo2Text,
  required String bpSystolicText,
  required String bpDiastolicText,
  required String heartRateText,
  required String bloodGlucoseText,
  required bool isUrgent,
  required bool followUpRequired,
  required String followUpDate,
  required LocationInput location,
  required String clientCreatedAt,
}) {
  final errors = <String, String>{};

  int? spo2;
  if (spo2Text.trim().isNotEmpty) {
    final parsed = int.tryParse(spo2Text.trim());
    if (parsed == null ||
        parsed < AppLimits.spo2Min ||
        parsed > AppLimits.spo2Max) {
      errors['spo2Text'] =
          'Enter a valid SpO₂ percentage (${AppLimits.spo2Min}–${AppLimits.spo2Max})';
    } else {
      spo2 = parsed;
    }
  }

  int? systolic;
  if (bpSystolicText.trim().isNotEmpty) {
    final parsed = int.tryParse(bpSystolicText.trim());
    if (parsed == null ||
        parsed < AppLimits.bpSystolicMin ||
        parsed > AppLimits.bpSystolicMax) {
      errors['bpSystolicText'] =
          'Enter a valid systolic pressure (${AppLimits.bpSystolicMin}–${AppLimits.bpSystolicMax})';
    } else {
      systolic = parsed;
    }
  }

  int? diastolic;
  if (bpDiastolicText.trim().isNotEmpty) {
    final parsed = int.tryParse(bpDiastolicText.trim());
    if (parsed == null ||
        parsed < AppLimits.bpDiastolicMin ||
        parsed > AppLimits.bpDiastolicMax) {
      errors['bpDiastolicText'] =
          'Enter a valid diastolic pressure (${AppLimits.bpDiastolicMin}–${AppLimits.bpDiastolicMax})';
    } else {
      diastolic = parsed;
    }
  }

  if ((bpSystolicText.trim().isEmpty) != (bpDiastolicText.trim().isEmpty)) {
    if (bpSystolicText.trim().isEmpty) {
      errors.putIfAbsent(
        'bpSystolicText',
        () => 'Enter systolic BP alongside diastolic BP',
      );
    } else {
      errors.putIfAbsent(
        'bpDiastolicText',
        () => 'Enter diastolic BP alongside systolic BP',
      );
    }
  } else if (systolic != null && diastolic != null && diastolic >= systolic) {
    errors.putIfAbsent(
      'bpDiastolicText',
      () => 'Diastolic blood pressure must be lower than systolic blood pressure',
    );
  }

  int? heartRate;
  if (heartRateText.trim().isNotEmpty) {
    final parsed = int.tryParse(heartRateText.trim());
    if (parsed == null ||
        parsed < AppLimits.heartRateMin ||
        parsed > AppLimits.heartRateMax) {
      errors['heartRateText'] =
          'Enter a valid heart rate (${AppLimits.heartRateMin}–${AppLimits.heartRateMax})';
    } else {
      heartRate = parsed;
    }
  }

  double? glucose;
  if (bloodGlucoseText.trim().isNotEmpty) {
    final parsed = double.tryParse(bloodGlucoseText.trim());
    if (parsed == null ||
        parsed < AppLimits.bloodGlucoseMin ||
        parsed > AppLimits.bloodGlucoseMax) {
      errors['bloodGlucoseText'] =
          'Enter a valid blood glucose reading (${AppLimits.bloodGlucoseMin}–${AppLimits.bloodGlucoseMax})';
    } else {
      glucose = parsed;
    }
  }

  final trimmedNotes = notes.trim();
  if (trimmedNotes.length > AppLimits.notesMaxLength) {
    errors['notes'] =
        'Notes must be ${AppLimits.notesMaxLength} characters or fewer';
  }

  final trimmedDate = followUpDate.trim();
  if (followUpRequired) {
    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(trimmedDate)) {
      errors['followUpDate'] = 'Date must be in YYYY-MM-DD format';
    } else if (trimmedDate.compareTo(todayYyyyMmDd()) < 0) {
      errors['followUpDate'] = 'Follow-up date cannot be before today';
    }
  }

  if (errors.isNotEmpty) {
    return PatientLogValidationResult(errors: errors);
  }

  return PatientLogValidationResult(
    errors: const {},
    payload: {
      'id': id,
      'patientId': patientId,
      'clientCreatedAt': clientCreatedAt,
      'notes': trimmedNotes.isEmpty ? null : trimmedNotes,
      'spo2Percent': spo2,
      'bpSystolicMmHg': systolic,
      'bpDiastolicMmHg': diastolic,
      'heartRateBpm': heartRate,
      'bloodGlucoseMmolL': glucose,
      'isUrgent': isUrgent,
      'followUpRequired': followUpRequired,
      'followUpDate': followUpRequired ? trimmedDate : null,
      'location': location.toJson(),
    },
  );
}

final RegExp e164PhoneRegex = RegExp(r'^\+[1-9][0-9]{6,14}$');
