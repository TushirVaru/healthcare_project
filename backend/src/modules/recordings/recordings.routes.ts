import {
  completeRecordingDataSchema,
  createUploadUrlRequestSchema,
  envelopeSchema,
  playbackUrlDataSchema,
  uploadUrlDataSchema,
  uuidSchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ok } from '../../shared/http/envelope.js';
import { AuditService } from '../audit/audit.service.js';
import { RecordingsRepository } from './recordings.repository.js';
import { RecordingsService } from './recordings.service.js';

const recordingParamsSchema = z.object({
  recordingId: uuidSchema,
});

export const recordingsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new RecordingsService(
    new RecordingsRepository(app.db),
    app.storage,
    new AuditService(app.db),
  );

  app.post(
    '/upload-url',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Recordings'],
        summary: 'Mint a short-lived signed PUT URL for a voice or video recording',
        security: [{ bearerAuth: [] }],
        body: createUploadUrlRequestSchema,
        response: {
          201: envelopeSchema(uploadUrlDataSchema),
        },
      },
    },
    async (request, reply) => {
      const data = await service.createUploadUrl(request.user, request.body);
      return reply.status(201).send(ok(data));
    },
  );

  app.post(
    '/:recordingId/complete',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Recordings'],
        summary: 'Verify uploaded recording size + SHA-256 and mark UPLOADED',
        security: [{ bearerAuth: [] }],
        params: recordingParamsSchema,
        response: {
          200: envelopeSchema(completeRecordingDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.completeUpload(request.user, request.params.recordingId, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );

  app.get(
    '/:recordingId/playback-url',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Recordings'],
        summary: 'Mint a 5-minute signed playback URL for an uploaded recording',
        security: [{ bearerAuth: [] }],
        params: recordingParamsSchema,
        response: {
          200: envelopeSchema(playbackUrlDataSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getPlaybackUrl(request.user, request.params.recordingId, {
        ip: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      });
      return ok(data);
    },
  );
};
