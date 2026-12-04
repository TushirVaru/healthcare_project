import type { FastifyError, FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { AppError, ERROR_CATALOGUE, type ErrorCode } from '../shared/errors.js';

const STATUS_CODE_MAP: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'AUTH_TOKEN_INVALID',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'VALIDATION_ERROR',
  423: 'AUTH_ACCOUNT_LOCKED',
  429: 'RATE_LIMITED',
};

export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    return reply.status(404).send({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${request.method} ${request.url} not found`,
        details: [],
        requestId: request.id,
      },
    });
  });

  app.setErrorHandler((err: FastifyError | Error, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      const details = err.validation.map((issue) => ({
        path: issue.instancePath.replace(/^\//, '').replace(/\//g, '.'),
        message: issue.message ?? 'Invalid value',
      }));
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: ERROR_CATALOGUE.VALIDATION_ERROR.message,
          details,
          requestId: request.id,
        },
      });
    }

    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: ERROR_CATALOGUE.VALIDATION_ERROR.message,
          details,
          requestId: request.id,
        },
      });
    }

    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          requestId: request.id,
        },
      });
    }

    if (isResponseSerializationError(err)) {
      request.log.error({ err }, 'Response serialization failed');
      return reply.status(500).send({
        error: {
          code: 'INTERNAL_ERROR',
          message: ERROR_CATALOGUE.INTERNAL_ERROR.message,
          details: [],
          requestId: request.id,
        },
      });
    }

    const statusCode =
      'statusCode' in err && typeof err.statusCode === 'number' ? err.statusCode : 500;

    if (statusCode >= 400 && statusCode < 500) {
      const code = STATUS_CODE_MAP[statusCode] ?? 'BAD_REQUEST';
      return reply.status(statusCode).send({
        error: {
          code,
          message: ERROR_CATALOGUE[code].message,
          details: [],
          requestId: request.id,
        },
      });
    }

    // Never expose internal error messages, SQL text, constraint names, or stack traces
    request.log.error({ err }, 'Unhandled internal error');
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: ERROR_CATALOGUE.INTERNAL_ERROR.message,
        details: [],
        requestId: request.id,
      },
    });
  });
}
