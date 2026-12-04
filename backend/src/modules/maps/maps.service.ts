import type { GeoJsonFeatureCollection, MapLogsQuery } from '@healthcare/contracts';
import { validation } from '../../shared/errors.js';
import type { MapBbox, MapLogRow, MapsRepository } from './maps.repository.js';

export function parseBbox(raw?: string): MapBbox | undefined {
  if (!raw) return undefined;
  const parts = raw.split(',').map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw validation('Invalid bbox query parameter; expected minLng,minLat,maxLng,maxLat', [
      { path: 'bbox', message: 'Expected 4 comma-separated numbers' },
    ]);
  }
  const [minLng, minLat, maxLng, maxLat] = parts as [number, number, number, number];
  if (
    minLng < -180 ||
    maxLng > 180 ||
    minLat < -90 ||
    maxLat > 90 ||
    minLng > maxLng ||
    minLat > maxLat
  ) {
    throw validation('Invalid bbox coordinates', [
      { path: 'bbox', message: 'Bounding box coordinates are out of range' },
    ]);
  }
  return { minLng, minLat, maxLng, maxLat };
}

function toFeatureCollection(rows: MapLogRow[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: rows.map((r) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [r.longitude, r.latitude],
      },
      properties: {
        id: r.id,
        patientId: r.patientId,
        patientName: r.patientName,
        patientAddress: `${r.addressLine}, ${r.locality}, ${r.city} ${r.postalCode}`,
        healthWorkerId: r.healthWorkerId,
        clientCreatedAt: r.clientCreatedAt.toISOString(),
        isUrgent: r.isUrgent,
        followUpRequired: r.followUpRequired,
        spo2Percent: r.spo2Percent,
        bpSystolicMmHg: r.bpSystolicMmHg,
        bpDiastolicMmHg: r.bpDiastolicMmHg,
        heartRateBpm: r.heartRateBpm,
      },
    })),
  };
}

export class MapsService {
  constructor(private readonly repo: MapsRepository) {}

  async getWorkerMapLogs(workerId: string, query: MapLogsQuery): Promise<GeoJsonFeatureCollection> {
    const bbox = parseBbox(query.bbox);
    const rows = await this.repo.listMapLogs({
      workerId,
      from: query.from,
      to: query.to,
      urgent: query.urgent,
      followUp: query.followUp,
      bbox,
    });
    return toFeatureCollection(rows);
  }

  async getAdminMapLogs(query: MapLogsQuery): Promise<GeoJsonFeatureCollection> {
    const bbox = parseBbox(query.bbox);
    const rows = await this.repo.listMapLogs({
      workerId: query.workerId,
      from: query.from,
      to: query.to,
      urgent: query.urgent,
      followUp: query.followUp,
      bbox,
    });
    return toFeatureCollection(rows);
  }
}
