class ErrorCatalogue {
  ErrorCatalogue._();

  static const Map<String, String> messages = {
    'AUTH_INVALID_CREDENTIALS': 'Phone number or password is incorrect.',
    'AUTH_ACCOUNT_LOCKED':
        'Account is temporarily locked due to repeated failed login attempts. Try again later.',
    'AUTH_TOKEN_EXPIRED': 'Authentication token has expired.',
    'AUTH_TOKEN_INVALID': 'Invalid or missing authentication token.',
    'AUTH_TOKEN_REUSED': 'Session expired due to token reuse. Please sign in again.',
    'AUTH_PASSWORD_CHANGE_REQUIRED':
        'You must change your temporary password before continuing.',
    'AUTH_CURRENT_PASSWORD_INVALID': 'Current password is incorrect.',
    'FORBIDDEN': 'You do not have permission to perform this action.',
    'NOT_FOUND': 'Requested resource was not found.',
    'CONFLICT': 'The request conflicts with the current state of the resource.',
    'VALIDATION_ERROR': 'Request validation failed.',
    'BAD_REQUEST': 'Malformed request.',
    'PAYLOAD_TOO_LARGE': 'Request payload exceeds the maximum allowed size.',
    'UNSUPPORTED_MEDIA_TYPE': 'Unsupported media type.',
    'RATE_LIMITED': 'Too many requests. Please try again later.',
    'PATIENT_NOT_ASSIGNED': 'This patient is not assigned to you.',
    'WORKER_INACTIVE': 'Health worker account is inactive.',
    'INVALID_ASSIGNEE_ROLE': 'Patients can only be assigned to an active health worker.',
    'LOG_ALREADY_EXISTS': 'A checkup log with this ID already exists.',
    'RECORDING_TOO_LONG': 'Recording duration exceeds the maximum allowed limit.',
    'RECORDING_TOO_LARGE': 'Recording size exceeds the maximum allowed limit.',
    'RECORDING_NOT_UPLOADED': 'Recording file has not been uploaded yet.',
    'RECORDING_ALREADY_EXISTS': 'A recording of this kind already exists for this log.',
    'RECORDING_VERIFICATION_FAILED':
        'Uploaded recording failed size or checksum verification.',
    'INTERNAL_ERROR': 'An unexpected internal error occurred.',
  };

  static String getMessage(String? code) {
    if (code != null && messages.containsKey(code)) {
      return messages[code]!;
    }
    return messages['INTERNAL_ERROR']!;
  }
}
