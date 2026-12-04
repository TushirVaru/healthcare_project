import crypto from 'node:crypto';
import {
  completeRecordingDataSchema,
  envelopeSchema,
  LocationStatus,
  playbackUrlDataSchema,
  uploadUrlDataSchema,
} from '@healthcare/contracts';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Recordings contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.26.0');
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('validates upload-url, complete, playback-url, and domain error envelopes', async () => {
    const logId = uuidv7();
    await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload: {
        id: logId,
        patientId: ctx.patient1Id,
        clientCreatedAt: '2026-12-03T08:30:00.000Z',
        isUrgent: false,
        followUpRequired: false,
        location: {
          latitude: null,
          longitude: null,
          accuracyM: null,
          capturedAt: null,
          status: LocationStatus.NO_FIX,
          isMocked: false,
        },
      },
    });

    const bytes = Buffer.from('contract-audio-sample');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');

    const badLen = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload: {
        logId,
        kind: 'video',
        sizeBytes: bytes.byteLength,
        sha256,
        durationMs: 25_000,
        mimeType: 'video/mp4',
      },
    });
    expect(badLen.statusCode).toBe(422);
    assertValidErrorEnvelope(badLen.json(), 'RECORDING_TOO_LONG');

    const upRes = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload: {
        logId,
        kind: 'voice',
        sizeBytes: bytes.byteLength,
        sha256,
        durationMs: 4000,
        mimeType: 'audio/mp4',
      },
    });
    expect(upRes.statusCode).toBe(201);
    const up = envelopeSchema(uploadUrlDataSchema).parse(upRes.json());

    const incompleteRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/recordings/${up.data.recordingId}/complete`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(incompleteRes.statusCode).toBe(409);
    assertValidErrorEnvelope(incompleteRes.json(), 'RECORDING_NOT_UPLOADED');

    const putRes = await ctx.app.inject({
      method: 'PUT',
      url: new URL(up.data.uploadUrl).pathname,
      headers: { 'content-type': 'audio/mp4' },
      payload: bytes,
    });
    expect(putRes.statusCode).toBe(204);

    const compRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/recordings/${up.data.recordingId}/complete`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(compRes.statusCode).toBe(200);
    envelopeSchema(completeRecordingDataSchema).parse(compRes.json());

    const playRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/recordings/${up.data.recordingId}/playback-url`,
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(playRes.statusCode).toBe(200);
    envelopeSchema(playbackUrlDataSchema).parse(playRes.json());
  });
});
