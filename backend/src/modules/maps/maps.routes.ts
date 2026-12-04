import {
  envelopeSchema,
  geoJsonFeatureCollectionSchema,
  mapLogsQuerySchema,
} from '@healthcare/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { ok } from '../../shared/http/envelope.js';
import { MapsRepository } from './maps.repository.js';
import { MapsService } from './maps.service.js';

export const mapsRoutes: FastifyPluginAsyncZod = async (app) => {
  const service = new MapsService(new MapsRepository(app.db));
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.get(
    '/me/map/logs',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Maps'],
        summary: 'Get GeoJSON FeatureCollection of logs created by the current worker',
        security: [{ bearerAuth: [] }],
        querystring: mapLogsQuerySchema,
        response: {
          200: envelopeSchema(geoJsonFeatureCollectionSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getWorkerMapLogs(request.user.id, request.query);
      return ok(data);
    },
  );

  app.get(
    '/admin/map/logs',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Maps'],
        summary: 'Get GeoJSON FeatureCollection of all field checkup logs (Admin)',
        security: [{ bearerAuth: [] }],
        querystring: mapLogsQuerySchema,
        response: {
          200: envelopeSchema(geoJsonFeatureCollectionSchema),
        },
      },
    },
    async (request) => {
      const data = await service.getAdminMapLogs(request.query);
      return ok(data);
    },
  );
};
