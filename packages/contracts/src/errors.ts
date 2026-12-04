export interface ErrorCatalogueEntry {
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export const ERROR_CATALOGUE = {
  AUTH_INVALID_CREDENTIALS: {
    code: 'AUTH_INVALID_CREDENTIALS',
    status: 401,
    message: 'Phone number or password is incorrect.',
  },
  AUTH_ACCOUNT_LOCKED: {
    code: 'AUTH_ACCOUNT_LOCKED',
    status: 423,
    message: 'Account is temporarily locked due to repeated failed login attempts. Try again later.',
  },
  AUTH_TOKEN_EXPIRED: {
    code: 'AUTH_TOKEN_EXPIRED',
    status: 401,
    message: 'Authentication token has expired.',
  },
  AUTH_TOKEN_INVALID: {
    code: 'AUTH_TOKEN_INVALID',
    status: 401,
    message: 'Invalid or missing authentication token.',
  },
  AUTH_TOKEN_REUSED: {
    code: 'AUTH_TOKEN_REUSED',
    status: 401,
    message: 'Session expired due to token reuse. Please sign in again.',
  },
  AUTH_PASSWORD_CHANGE_REQUIRED: {
    code: 'AUTH_PASSWORD_CHANGE_REQUIRED',
    status: 403,
    message: 'You must change your temporary password before continuing.',
  },
  AUTH_CURRENT_PASSWORD_INVALID: {
    code: 'AUTH_CURRENT_PASSWORD_INVALID',
    status: 401,
    message: 'Current password is incorrect.',
  },
  FORBIDDEN: {
    code: 'FORBIDDEN',
    status: 403,
    message: 'You do not have permission to perform this action.',
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    status: 404,
    message: 'Requested resource was not found.',
  },
  CONFLICT: {
    code: 'CONFLICT',
    status: 409,
    message: 'The request conflicts with the current state of the resource.',
  },
  VALIDATION_ERROR: {
    code: 'VALIDATION_ERROR',
    status: 400,
    message: 'Request validation failed.',
  },
  BAD_REQUEST: {
    code: 'BAD_REQUEST',
    status: 400,
    message: 'Malformed request.',
  },
  PAYLOAD_TOO_LARGE: {
    code: 'PAYLOAD_TOO_LARGE',
    status: 413,
    message: 'Request payload exceeds the maximum allowed size.',
  },
  UNSUPPORTED_MEDIA_TYPE: {
    code: 'UNSUPPORTED_MEDIA_TYPE',
    status: 415,
    message: 'Unsupported media type.',
  },
  RATE_LIMITED: {
    code: 'RATE_LIMITED',
    status: 429,
    message: 'Too many requests. Please try again later.',
  },
  PATIENT_NOT_ASSIGNED: {
    code: 'PATIENT_NOT_ASSIGNED',
    status: 403,
    message: 'This patient is not assigned to you.',
  },
  WORKER_INACTIVE: {
    code: 'WORKER_INACTIVE',
    status: 409,
    message: 'Health worker account is inactive.',
  },
  INVALID_ASSIGNEE_ROLE: {
    code: 'INVALID_ASSIGNEE_ROLE',
    status: 422,
    message: 'Patients can only be assigned to an active health worker.',
  },
  LOG_ALREADY_EXISTS: {
    code: 'LOG_ALREADY_EXISTS',
    status: 409,
    message: 'A checkup log with this ID already exists.',
  },
  RECORDING_TOO_LONG: {
    code: 'RECORDING_TOO_LONG',
    status: 422,
    message: 'Recording duration exceeds the maximum allowed limit.',
  },
  RECORDING_TOO_LARGE: {
    code: 'RECORDING_TOO_LARGE',
    status: 413,
    message: 'Recording size exceeds the maximum allowed limit.',
  },
  RECORDING_NOT_UPLOADED: {
    code: 'RECORDING_NOT_UPLOADED',
    status: 409,
    message: 'Recording file has not been uploaded yet.',
  },
  RECORDING_ALREADY_EXISTS: {
    code: 'RECORDING_ALREADY_EXISTS',
    status: 409,
    message: 'A recording of this kind already exists for this log.',
  },
  RECORDING_VERIFICATION_FAILED: {
    code: 'RECORDING_VERIFICATION_FAILED',
    status: 422,
    message: 'Uploaded recording failed size or checksum verification.',
  },
  INTERNAL_ERROR: {
    code: 'INTERNAL_ERROR',
    status: 500,
    message: 'An unexpected internal error occurred.',
  },
} as const satisfies Record<string, ErrorCatalogueEntry>;

export type ErrorCode = keyof typeof ERROR_CATALOGUE;

export function getErrorMessage(code: string): string {
  if (code in ERROR_CATALOGUE) {
    return ERROR_CATALOGUE[code as ErrorCode].message;
  }
  return ERROR_CATALOGUE.INTERNAL_ERROR.message;
}
