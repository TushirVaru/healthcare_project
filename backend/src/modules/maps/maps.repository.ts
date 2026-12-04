import { and, desc, eq, gte, isNotNull, lte, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patientLogs, patients } from '../../db/schema/index.js';

export interface MapLogRow {
  id: string;
  patientId: string;
  patientName: string;
  addressLine: string;
  locality: string;
  city: string;
  postalCode: string;
  healthWorkerId: string;
  clientCreatedAt: Date;
  isUrgent: boolean;
  followUpRequired: boolean;
  spo2Percent: number | null;
  bpSystolicMmHg: number | null;
  bpDiastolicMmHg: number | null;
  heartRateBpm: number | null;
  latitude: number;
  longitude: number;
}

export interface MapBbox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export interface ListMapLogsFilter {
  workerId?: string;
  from?: string;
  to?: string;
  urgent?: boolean;
  followUp?: boolean;
  bbox?: MapBbox;
}

export class MapsRepository {
  constructor(private readonly db: Database) {}

  async listMapLogs(filter: ListMapLogsFilter): Promise<MapLogRow[]> {
    const conditions: SQL[] = [isNotNull(patientLogs.latitude), isNotNull(patientLogs.longitude)];

    if (filter.workerId) conditions.push(eq(patientLogs.healthWorkerId, filter.workerId));
    if (filter.from) conditions.push(gte(patientLogs.clientCreatedAt, new Date(filter.from)));
    if (filter.to) conditions.push(lte(patientLogs.clientCreatedAt, new Date(filter.to)));
    if (filter.urgent !== undefined) conditions.push(eq(patientLogs.isUrgent, filter.urgent));
    if (filter.followUp !== undefined) {
      conditions.push(eq(patientLogs.followUpRequired, filter.followUp));
    }
    if (filter.bbox) {
      conditions.push(gte(patientLogs.longitude, filter.bbox.minLng));
      conditions.push(lte(patientLogs.longitude, filter.bbox.maxLng));
      conditions.push(gte(patientLogs.latitude, filter.bbox.minLat));
      conditions.push(lte(patientLogs.latitude, filter.bbox.maxLat));
    }

    const rows = await this.db
      .select({
        id: patientLogs.id,
        patientId: patientLogs.patientId,
        patientName: patients.fullName,
        addressLine: patients.addressLine,
        locality: patients.locality,
        city: patients.city,
        postalCode: patients.postalCode,
        healthWorkerId: patientLogs.healthWorkerId,
        clientCreatedAt: patientLogs.clientCreatedAt,
        isUrgent: patientLogs.isUrgent,
        followUpRequired: patientLogs.followUpRequired,
        spo2Percent: patientLogs.spo2Percent,
        bpSystolicMmHg: patientLogs.bpSystolicMmHg,
        bpDiastolicMmHg: patientLogs.bpDiastolicMmHg,
        heartRateBpm: patientLogs.heartRateBpm,
        latitude: patientLogs.latitude,
        longitude: patientLogs.longitude,
      })
      .from(patientLogs)
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .where(and(...conditions))
      .orderBy(desc(patientLogs.clientCreatedAt))
      .limit(1000);

    return rows.filter((r): r is MapLogRow => r.latitude !== null && r.longitude !== null);
  }
}
