class LocationStatus {
  LocationStatus._();

  static const int ok = 0;
  static const int lowAccuracy = 1;
  static const int noFix = 2;
  static const int permissionDenied = 3;

  static String label(int status) {
    switch (status) {
      case ok:
        return 'Good';
      case lowAccuracy:
        return 'Low accuracy';
      case noFix:
        return 'No fix';
      case permissionDenied:
        return 'Permission denied';
      default:
        return 'No fix';
    }
  }
}

/// ISO/IEC 5218 representation of human sexes.
class PatientSex {
  PatientSex._();

  static const int notKnown = 0;
  static const int male = 1;
  static const int female = 2;
  static const int notApplicable = 9;

  static String label(int sex) {
    switch (sex) {
      case male:
        return 'Male';
      case female:
        return 'Female';
      case notApplicable:
        return 'Not applicable';
      case notKnown:
      default:
        return 'Not known';
    }
  }
}

class RecordingUploadStatus {
  RecordingUploadStatus._();

  static const int pending = 0;
  static const int uploaded = 1;
  static const int failed = 2;

  static String label(int status) {
    switch (status) {
      case pending:
        return 'Pending upload';
      case uploaded:
        return 'Uploaded';
      case failed:
      default:
        return 'Upload failed';
    }
  }
}
