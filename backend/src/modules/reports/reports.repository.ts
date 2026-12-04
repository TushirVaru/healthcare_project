import { and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patientLogs, patients, recordings, users } from '../../db/schema/index.js';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import type { PatientLogDbRow, RecordingDbRow } from '../patient-logs/patient-log.mapper.js';
import { PatientsRepository, type PatientDbRow } from '../patients/patients.repository.js';

export interface LogAggregateSummary {
  totalLogs: number;
  patientsSeen: number;
  activeDays: number;
  urgentLogs: number;
  followUpsDue: number;
  voiceUploadedLogs: number;
  videoUploadedLogs: number;
  goodLocationLogs: number;
  avgSpo2Percent: number | null;
  avgBpSystolicMmHg: number | null;
  avgBpDiastolicMmHg: number | null;
}

export interface DailyLogCountRow {
  date: string;
  count: number;
}

export interface PatientTotalsRow {
  totalPatients: number;
  assignedPatients: number;
  unassignedPatients: number;
  activeWorkers: number;
}

export interface WorkerLeaderboardDbRow {
  workerId: string;
  fullName: string;
  phone: string;
  isActive: boolean;
  assignedPatients: number;
  totalLogs: number;
  patientsSeen: number;
  voiceUploadedLogs: number;
  videoUploadedLogs: number;
  goodLocationLogs: number;
  urgentLogs: number;
}

export class ReportsRepository {
  private readonly patientsRepo: PatientsRepository;

  constructor(private readonly db: Database) {
    this.patientsRepo = new PatientsRepository(db);
  }

  private buildDateConditions(from?: string, to?: string, workerId?: string): SQL[] {
    const conditions: SQL[] = [];
    if (workerId) conditions.push(eq(patientLogs.healthWorkerId, workerId));
    if (from) conditions.push(gte(patientLogs.clientCreatedAt, new Date(from)));
    if (to) conditions.push(lte(patientLogs.clientCreatedAt, new Date(to)));
    return conditions;
  }

  async getAggregateSummary(range: {
    from?: string;
    to?: string;
    workerId?: string;
  }): Promise<LogAggregateSummary> {
    const conditions = this.buildDateConditions(range.from, range.to, range.workerId);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select({
        totalLogs: sql<number>`count(*)::int`,
        patientsSeen: sql<number>`count(distinct ${patientLogs.patientId})::int`,
        activeDays: sql<number>`count(distinct (${patientLogs.clientCreatedAt} at time zone 'UTC')::date)::int`,
        urgentLogs: sql<number>`count(*) filter (where ${patientLogs.isUrgent})::int`,
        followUpsDue: sql<number>`count(*) filter (where ${patientLogs.followUpRequired})::int`,
        voiceUploadedLogs: sql<number>`count(*) filter (where exists (select 1 from "recordings" r where r.patient_log_id = "patient_logs"."id" and r.kind = 1 and r.upload_status = 1))::int`,
        videoUploadedLogs: sql<number>`count(*) filter (where exists (select 1 from "recordings" r where r.patient_log_id = "patient_logs"."id" and r.kind = 2 and r.upload_status = 1))::int`,
        goodLocationLogs: sql<number>`count(*) filter (where ${patientLogs.locationStatus} = 0)::int`,
        avgSpo2Percent: sql<number | null>`avg(${patientLogs.spo2Percent})::float8`,
        avgBpSystolicMmHg: sql<number | null>`avg(${patientLogs.bpSystolicMmHg})::float8`,
        avgBpDiastolicMmHg: sql<number | null>`avg(${patientLogs.bpDiastolicMmHg})::float8`,
      })
      .from(patientLogs)
      .where(whereClause);

    const row = rows[0];
    return {
      totalLogs: row?.totalLogs ?? 0,
      patientsSeen: row?.patientsSeen ?? 0,
      activeDays: row?.activeDays ?? 0,
      urgentLogs: row?.urgentLogs ?? 0,
      followUpsDue: row?.followUpsDue ?? 0,
      voiceUploadedLogs: row?.voiceUploadedLogs ?? 0,
      videoUploadedLogs: row?.videoUploadedLogs ?? 0,
      goodLocationLogs: row?.goodLocationLogs ?? 0,
      avgSpo2Percent: row?.avgSpo2Percent ?? null,
      avgBpSystolicMmHg: row?.avgBpSystolicMmHg ?? null,
      avgBpDiastolicMmHg: row?.avgBpDiastolicMmHg ?? null,
    };
  }

  async getDailyLogCounts(range: {
    from?: string;
    to?: string;
    workerId?: string;
  }): Promise<DailyLogCountRow[]> {
    const conditions = this.buildDateConditions(range.from, range.to, range.workerId);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const dayExpr = sql<string>`to_char((${patientLogs.clientCreatedAt} at time zone 'UTC')::date, 'YYYY-MM-DD')`;

    return this.db
      .select({
        date: dayExpr,
        count: sql<number>`count(*)::int`,
      })
      .from(patientLogs)
      .where(whereClause)
      .groupBy(dayExpr)
      .orderBy(asc(dayExpr));
  }

  async getPatientAndWorkerTotals(): Promise<PatientTotalsRow> {
    const [pRow] = await this.db
      .select({
        totalPatients: sql<number>`count(*)::int`,
        assignedPatients: sql<number>`count(*) filter (where ${patients.assignedWorkerId} is not null)::int`,
        unassignedPatients: sql<number>`count(*) filter (where ${patients.assignedWorkerId} is null)::int`,
      })
      .from(patients);

    const [wRow] = await this.db
      .select({
        activeWorkers: sql<number>`count(*)::int`,
      })
      .from(users)
      .where(and(eq(users.accessLevel, AccessLevel.HEALTH_WORKER), eq(users.isActive, true)));

    return {
      totalPatients: pRow?.totalPatients ?? 0,
      assignedPatients: pRow?.assignedPatients ?? 0,
      unassignedPatients: pRow?.unassignedPatients ?? 0,
      activeWorkers: wRow?.activeWorkers ?? 0,
    };
  }

  async getWorkerLeaderboard(range: {
    from?: string;
    to?: string;
  }): Promise<WorkerLeaderboardDbRow[]> {
    const joinConditions: SQL[] = [eq(patientLogs.healthWorkerId, users.id)];
    if (range.from) joinConditions.push(gte(patientLogs.clientCreatedAt, new Date(range.from)));
    if (range.to) joinConditions.push(lte(patientLogs.clientCreatedAt, new Date(range.to)));

    const totalLogsExpr = sql<number>`count(${patientLogs.id})::int`;

    return this.db
      .select({
        workerId: users.id,
        fullName: users.fullName,
        phone: users.phone,
        isActive: users.isActive,
        assignedPatients: sql<number>`(SELECT count(*)::int FROM "patients" p WHERE p.assigned_worker_id = "users"."id")`,
        totalLogs: totalLogsExpr,
        patientsSeen: sql<number>`count(distinct ${patientLogs.patientId})::int`,
        voiceUploadedLogs: sql<number>`count(*) filter (where exists (select 1 from "recordings" r where r.patient_log_id = "patient_logs"."id" and r.kind = 1 and r.upload_status = 1))::int`,
        videoUploadedLogs: sql<number>`count(*) filter (where exists (select 1 from "recordings" r where r.patient_log_id = "patient_logs"."id" and r.kind = 2 and r.upload_status = 1))::int`,
        goodLocationLogs: sql<number>`count(*) filter (where ${patientLogs.locationStatus} = 0)::int`,
        urgentLogs: sql<number>`count(*) filter (where ${patientLogs.isUrgent})::int`,
      })
      .from(users)
      .leftJoin(patientLogs, and(...joinConditions))
      .where(eq(users.accessLevel, AccessLevel.HEALTH_WORKER))
      .groupBy(users.id, users.fullName, users.phone, users.isActive)
      .orderBy(desc(totalLogsExpr), asc(users.fullName));
  }

  async getPatientReportData(
    patientId: string,
    range: { from?: string; to?: string },
  ): Promise<{
    patient: PatientDbRow | null;
    logs: PatientLogDbRow[];
    recordingsByLogId: Map<string, RecordingDbRow[]>;
  }> {
    const patient = await this.patientsRepo.findPatientById(patientId);
    if (!patient) {
      return { patient: null, logs: [], recordingsByLogId: new Map() };
    }

    const conditions: SQL[] = [eq(patientLogs.patientId, patientId)];
    if (range.from) conditions.push(gte(patientLogs.clientCreatedAt, new Date(range.from)));
    if (range.to) conditions.push(lte(patientLogs.clientCreatedAt, new Date(range.to)));

    const logs = await this.db
      .select({
        id: patientLogs.id,
        patientId: patientLogs.patientId,
        healthWorkerId: patientLogs.healthWorkerId,
        healthWorkerName: users.fullName,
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
      .leftJoin(users, eq(users.id, patientLogs.healthWorkerId))
      .where(and(...conditions))
      .orderBy(desc(patientLogs.clientCreatedAt));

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

    return { patient, logs, recordingsByLogId };
  }
}
