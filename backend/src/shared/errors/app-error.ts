import { ERROR_CATALOGUE, type ErrorCode } from './catalogue.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details: unknown[];

  constructor(
    code: ErrorCode,
    message?: string,
    details: unknown[] = [],
    statusCodeOverride?: number,
  ) {
    const entry = ERROR_CATALOGUE[code];
    super(message ?? entry.message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCodeOverride ?? entry.status;
    this.details = details;
  }
}

export function appError(code: ErrorCode, message?: string, details: unknown[] = []): AppError {
  return new AppError(code, message, details);
}

export function notFound(message?: string, details: unknown[] = []): AppError {
  return new AppError('NOT_FOUND', message, details);
}

export function forbidden(message?: string, details: unknown[] = []): AppError {
  return new AppError('FORBIDDEN', message, details);
}

export function unauthorized(message?: string, details: unknown[] = []): AppError {
  return new AppError('AUTH_TOKEN_INVALID', message, details);
}

export function conflict(message?: string, details: unknown[] = []): AppError {
  return new AppError('CONFLICT', message, details);
}

export function validation(message?: string, details: unknown[] = []): AppError {
  return new AppError('VALIDATION_ERROR', message, details);
}
