import {
  envelopeSchema,
  geoJsonFeatureCollectionSchema,
  LocationStatus,
} from '@healthcare/contracts';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  assertValidErrorEnvelope,
  createContractContext,
  type ContractContext,
} from './contract-helper.js';

const describeIfTestDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

describeIfTestDb('Maps contract tests', () => {
  let ctx: ContractContext;

  beforeAll(async () => {
    ctx = await createContractContext('10.27.0');
    await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
      payload: {
        id: uuidv7(),
        patientId: ctx.patient1Id,
        clientCreatedAt: '2026-12-03T08:30:00.000Z',
        isUrgent: false,
        followUpRequired: false,
        location: {
          latitude: 12.9352,
          longitude: 77.6245,
          accuracyM: 10,
          capturedAt: '2026-12-03T08:30:00.000Z',
          status: LocationStatus.OK,
          isMocked: false,
        },
      },
    });
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it('wraps GeoJSON FeatureCollection inside { data } and keeps [longitude, latitude]', async () => {
    const meMap = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me/map/logs',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(meMap.statusCode).toBe(200);
    const parsedMe = envelopeSchema(geoJsonFeatureCollectionSchema).parse(meMap.json());
    expect(parsedMe.data.features[0]?.geometry.coordinates).toEqual([77.6245, 12.9352]);

    const adminMap = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/admin/map/logs',
      headers: { authorization: `Bearer ${ctx.adminToken}` },
    });
    expect(adminMap.statusCode).toBe(200);
    const parsedAdmin = envelopeSchema(geoJsonFeatureCollectionSchema).parse(adminMap.json());
    expect(parsedAdmin.data.features[0]?.geometry.coordinates).toEqual([77.6245, 12.9352]);

    const badBbox = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me/map/logs?bbox=invalid',
      headers: { authorization: `Bearer ${ctx.workerAToken}` },
    });
    expect(badBbox.statusCode).toBe(400);
    assertValidErrorEnvelope(badBbox.json(), 'VALIDATION_ERROR');
  });
});
