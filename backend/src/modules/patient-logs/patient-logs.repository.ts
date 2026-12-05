import { and, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patientLogs, patients, recordings, users } from '../../db/schema/index.js';
import type { PatientLogDbRow, RecordingDbRow } from './patient-log.mapper.js';

export interface PatientOwnershipRow {
  id: string;
  assignedWorkerId: string | null;
}

export interface PatientLogWithOwnership extends PatientLogDbRow {
  assignedWorkerId: string | null;
}

export interface InsertPatientLogInput {
  id: string;
  patientId: string;
  healthWorkerId: string;
  notes: string | null;
  spo2Percent: number | null;
  bpSystolicMmHg: number | null;
  bpDiastolicMmHg: number | null;
  heartRateBpm: number | null;
  bloodGlucoseMmolL: number | null;
  isUrgent: boolean;
  followUpRequired: boolean;
  followUpDate: string | null;
  latitude: number | null;
  longitude: number | null;
  locationAccuracyM: number | null;
  locationCapturedAt: Date | null;
  locationStatus: number;
  locationIsMocked: boolean;
  locationAddress: string | null;
  clientCreatedAt: Date;
}

export interface ListAdminLogsFilter {
  workerId?: string;
  patientId?: string;
  from?: string;
  to?: string;
  urgent?: boolean;
  followUp?: boolean;
  q?: string;
  page: number;
  pageSize: number;
}

export class PatientLogsRepository {
  constructor(private readonly db: Database) {}

  async findPatientOwnership(patientId: string): Promise<PatientOwnershipRow | null> {
    const rows = await this.db
      .select({
        id: patients.id,
        assignedWorkerId: patients.assignedWorkerId,
      })
      .from(patients)
      .where(eq(patients.id, patientId))
      .limit(1);

    return rows[0] ?? null;
  }

  async findLogByIdWithRecordings(logId: string): Promise<{
    log: PatientLogWithOwnership;
    recordings: RecordingDbRow[];
  } | null> {
    const rows = await this.db
      .select({
        id: patientLogs.id,
        patientId: patientLogs.patientId,
        healthWorkerId: patientLogs.healthWorkerId,
        healthWorkerName: users.fullName,
        patientFullName: patients.fullName,
        patientAgeYears: patients.ageYears,
        patientSex: patients.sex,
        assignedWorkerId: patients.assignedWorkerId,
        notes: patientLogs.notes,
        spo2Percent: patientLogs.spo2Percent,
        bpSystolicMmHg: patientLogs.bpSystolicMmHg,
        bpDiastolicMmHg: patientLogs.bpDiastolicMmHg,
        heartRateBpm: patientLogs.heartRateBpm,
        bloodGlucoseMmolL: patientLogs.bloodGlucoseMmolL,
        isUrgent: patientLogs.isUrgent,
        followUpRequired: patientLogs.followUpRequired,
        followUpDate: patientLogs.followUpDate,
        latitude: patientLogs.latitude,
        longitude: patientLogs.longitude,
        locationAccuracyM: patientLogs.locationAccuracyM,
        locationCapturedAt: patientLogs.locationCapturedAt,
        locationStatus: patientLogs.locationStatus,
        locationIsMocked: patientLogs.locationIsMocked,
        locationAddress: patientLogs.locationAddress,
        clientCreatedAt: patientLogs.clientCreatedAt,
        receivedAt: patientLogs.receivedAt,
        createdAt: patientLogs.createdAt,
        updatedAt: patientLogs.updatedAt,
      })
      .from(patientLogs)
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .leftJoin(users, eq(users.id, patientLogs.healthWorkerId))
      .where(eq(patientLogs.id, logId))
      .limit(1);

    const log = rows[0];
    if (!log) return null;

    const recs = await this.db
      .select({
        id: recordings.id,
        patientLogId: recordings.patientLogId,
        kind: recordings.kind,
        mimeType: recordings.mimeType,
        durationMs: recordings.durationMs,
        sizeBytes: recordings.sizeBytes,
        uploadStatus: recordings.uploadStatus,
        uploadedAt: recordings.uploadedAt,
        clientCreatedAt: recordings.clientCreatedAt,
      })
      .from(recordings)
      .where(eq(recordings.patientLogId, log.id));

    return { log, recordings: recs };
  }

  async insertLog(input: InsertPatientLogInput): Promise<void> {
    await this.db.insert(patientLogs).values({
      id: input.id,
      patientId: input.patientId,
      healthWorkerId: input.healthWorkerId,
      notes: input.notes,
      spo2Percent: input.spo2Percent,
      bpSystolicMmHg: input.bpSystolicMmHg,
      bpDiastolicMmHg: input.bpDiastolicMmHg,
      heartRateBpm: input.heartRateBpm,
      bloodGlucoseMmolL: input.bloodGlucoseMmolL,
      isUrgent: input.isUrgent,
      followUpRequired: input.followUpRequired,
      followUpDate: input.followUpDate,
      latitude: input.latitude,
      longitude: input.longitude,
      locationAccuracyM: input.locationAccuracyM,
      locationCapturedAt: input.locationCapturedAt,
      locationStatus: input.locationStatus,
      locationIsMocked: input.locationIsMocked,
      locationAddress: input.locationAddress,
      clientCreatedAt: input.clientCreatedAt,
    });
  }

  async updateLocationAddress(logId: string, address: string): Promise<void> {
    await this.db
      .update(patientLogs)
      .set({ locationAddress: address })
      .where(eq(patientLogs.id, logId));
  }

  async listAdminLogs(filter: ListAdminLogsFilter): Promise<{
    logs: PatientLogDbRow[];
    recordingsByLogId: Map<string, RecordingDbRow[]>;
    total: number;
  }> {
    const conditions: SQL[] = [];
    if (filter.workerId) conditions.push(eq(patientLogs.healthWorkerId, filter.workerId));
    if (filter.patientId) conditions.push(eq(patientLogs.patientId, filter.patientId));
    if (filter.from) conditions.push(gte(patientLogs.clientCreatedAt, new Date(filter.from)));
    if (filter.to) conditions.push(lte(patientLogs.clientCreatedAt, new Date(filter.to)));
    if (filter.urgent !== undefined) conditions.push(eq(patientLogs.isUrgent, filter.urgent));
    if (filter.followUp !== undefined) {
      conditions.push(eq(patientLogs.followUpRequired, filter.followUp));
    }
    if (filter.q) {
      const pattern = `%${filter.q}%`;
      conditions.push(or(ilike(patientLogs.notes, pattern), ilike(patients.fullName, pattern))!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (filter.page - 1) * filter.pageSize;

    const countRows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(patientLogs)
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .where(whereClause);

    const logs = await this.db
      .select({
        id: patientLogs.id,
        patientId: patientLogs.patientId,
        healthWorkerId: patientLogs.healthWorkerId,
        healthWorkerName: users.fullName,
        patientFullName: patients.fullName,
        patientAgeYears: patients.ageYears,
        patientSex: patients.sex,
        notes: patientLogs.notes,
        spo2Percent: patientLogs.spo2Percent,
        bpSystolicMmHg: patientLogs.bpSystolicMmHg,
        bpDiastolicMmHg: patientLogs.bpDiastolicMmHg,
        heartRateBpm: patientLogs.heartRateBpm,
        bloodGlucoseMmolL: patientLogs.bloodGlucoseMmolL,
        isUrgent: patientLogs.isUrgent,
        followUpRequired: patientLogs.followUpRequired,
        followUpDate: patientLogs.followUpDate,
        latitude: patientLogs.latitude,
        longitude: patientLogs.longitude,
        locationAccuracyM: patientLogs.locationAccuracyM,
        locationCapturedAt: patientLogs.locationCapturedAt,
        locationStatus: patientLogs.locationStatus,
        locationIsMocked: patientLogs.locationIsMocked,
        locationAddress: patientLogs.locationAddress,
        clientCreatedAt: patientLogs.clientCreatedAt,
        receivedAt: patientLogs.receivedAt,
        createdAt: patientLogs.createdAt,
        updatedAt: patientLogs.updatedAt,
      })
      .from(patientLogs)
      .innerJoin(patients, eq(patients.id, patientLogs.patientId))
      .leftJoin(users, eq(users.id, patientLogs.healthWorkerId))
      .where(whereClause)
      .orderBy(desc(patientLogs.clientCreatedAt))
      .limit(filter.pageSize)
      .offset(offset);

    const logIds = logs.map((l) => l.id);
    const recordingsByLogId = new Map<string, RecordingDbRow[]>();
    if (logIds.length > 0) {
      const recRows = await this.db
        .select({
          id: recordings.id,
          patientLogId: recordings.patientLogId,
          kind: recordings.kind,
          mimeType: recordings.mimeType,
          durationMs: recordings.durationMs,
          sizeBytes: recordings.sizeBytes,
          uploadStatus: recordings.uploadStatus,
          uploadedAt: recordings.uploadedAt,
          clientCreatedAt: recordings.clientCreatedAt,
        })
        .from(recordings)
        .where(inArray(recordings.patientLogId, logIds));

      for (const rec of recRows) {
        const list = recordingsByLogId.get(rec.patientLogId) ?? [];
        list.push(rec);
        recordingsByLogId.set(rec.patientLogId, list);
      }
    }

    return {
      logs,
      recordingsByLogId,
      total: countRows[0]?.count ?? 0,
    };
  }
}
