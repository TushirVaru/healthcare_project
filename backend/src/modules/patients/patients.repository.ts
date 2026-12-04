import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patientLogs, patients, recordings, users } from '../../db/schema/index.js';
import type { PatientLogDbRow, RecordingDbRow } from '../patient-logs/patient-log.mapper.js';

export interface PatientDbRow {
  id: string;
  fullName: string;
  ageYears: number;
  sex: number;
  phone: string | null;
  addressLine: string;
  locality: string;
  city: string;
  postalCode: string;
  assignedWorkerId: string | null;
  workerFullName: string | null;
  workerPhone: string | null;
  workerIsActive: boolean | null;
  lastLogAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListAdminPatientsFilter {
  q?: string;
  locality?: string;
  city?: string;
  postalCode?: string;
  ageMin?: number;
  ageMax?: number;
  sex?: number;
  assigned?: string;
  page: number;
  pageSize: number;
}

export interface ListWorkerPatientsFilter {
  workerId: string;
  q?: string;
  locality?: string;
  page: number;
  pageSize: number;
}

export class PatientsRepository {
  constructor(private readonly db: Database) {}

  private baseSelect() {
    return {
      id: patients.id,
      fullName: patients.fullName,
      ageYears: patients.ageYears,
      sex: patients.sex,
      phone: patients.phone,
      addressLine: patients.addressLine,
      locality: patients.locality,
      city: patients.city,
      postalCode: patients.postalCode,
      assignedWorkerId: patients.assignedWorkerId,
      workerFullName: users.fullName,
      workerPhone: users.phone,
      workerIsActive: users.isActive,
      lastLogAt: sql<Date | null>`(SELECT max("l"."client_created_at") FROM "patient_logs" "l" WHERE "l"."patient_id" = "patients"."id")`,
      createdAt: patients.createdAt,
      updatedAt: patients.updatedAt,
    };
  }

  private async runListQuery(
    conditions: SQL[],
    page: number,
    pageSize: number,
  ): Promise<{ rows: PatientDbRow[]; total: number }> {
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * pageSize;

    const countRows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(patients)
      .where(whereClause);

    const rows = await this.db
      .select(this.baseSelect())
      .from(patients)
      .leftJoin(users, eq(users.id, patients.assignedWorkerId))
      .where(whereClause)
      .orderBy(asc(patients.fullName), asc(patients.id))
      .limit(pageSize)
      .offset(offset);

    return {
      rows,
      total: countRows[0]?.count ?? 0,
    };
  }

  async listAdminPatients(
    filter: ListAdminPatientsFilter,
  ): Promise<{ rows: PatientDbRow[]; total: number }> {
    const conditions: SQL[] = [];

    if (filter.q) {
      const pattern = `%${filter.q}%`;
      conditions.push(
        or(
          ilike(patients.fullName, pattern),
          ilike(patients.addressLine, pattern),
          ilike(patients.locality, pattern),
          ilike(patients.phone, pattern),
        )!,
      );
    }
    if (filter.locality) {
      conditions.push(ilike(patients.locality, filter.locality));
    }
    if (filter.city) {
      conditions.push(ilike(patients.city, filter.city));
    }
    if (filter.postalCode) {
      conditions.push(eq(patients.postalCode, filter.postalCode));
    }
    if (filter.ageMin !== undefined) {
      conditions.push(gte(patients.ageYears, filter.ageMin));
    }
    if (filter.ageMax !== undefined) {
      conditions.push(lte(patients.ageYears, filter.ageMax));
    }
    if (filter.sex !== undefined) {
      conditions.push(eq(patients.sex, filter.sex));
    }
    if (filter.assigned) {
      if (filter.assigned === 'unassigned') {
        conditions.push(isNull(patients.assignedWorkerId));
      } else if (filter.assigned === 'assigned') {
        conditions.push(isNotNull(patients.assignedWorkerId));
      } else {
        conditions.push(eq(patients.assignedWorkerId, filter.assigned));
      }
    }

    return this.runListQuery(conditions, filter.page, filter.pageSize);
  }

  async listWorkerPatients(
    filter: ListWorkerPatientsFilter,
  ): Promise<{ rows: PatientDbRow[]; total: number }> {
    const conditions: SQL[] = [eq(patients.assignedWorkerId, filter.workerId)];
    if (filter.q) {
      const pattern = `%${filter.q}%`;
      conditions.push(
        or(
          ilike(patients.fullName, pattern),
          ilike(patients.addressLine, pattern),
          ilike(patients.locality, pattern),
          ilike(patients.phone, pattern),
        )!,
      );
    }
    if (filter.locality) {
      conditions.push(ilike(patients.locality, filter.locality));
    }

    return this.runListQuery(conditions, filter.page, filter.pageSize);
  }

  async findPatientById(patientId: string): Promise<PatientDbRow | null> {
    const rows = await this.db
      .select(this.baseSelect())
      .from(patients)
      .leftJoin(users, eq(users.id, patients.assignedWorkerId))
      .where(eq(patients.id, patientId))
      .limit(1);

    return rows[0] ?? null;
  }

  async findPatientsByIds(patientIds: string[]): Promise<PatientDbRow[]> {
    if (patientIds.length === 0) return [];
    return this.db
      .select(this.baseSelect())
      .from(patients)
      .leftJoin(users, eq(users.id, patients.assignedWorkerId))
      .where(inArray(patients.id, patientIds))
      .orderBy(asc(patients.fullName));
  }

  async getFilterFacets(): Promise<{
    localities: string[];
    cities: string[];
    postalCodes: string[];
  }> {
    const [locRows, cityRows, postalRows] = await Promise.all([
      this.db
        .selectDistinct({ value: patients.locality })
        .from(patients)
        .orderBy(asc(patients.locality)),
      this.db.selectDistinct({ value: patients.city }).from(patients).orderBy(asc(patients.city)),
      this.db
        .selectDistinct({ value: patients.postalCode })
        .from(patients)
        .orderBy(asc(patients.postalCode)),
    ]);

    return {
      localities: locRows.map((r) => r.value),
      cities: cityRows.map((r) => r.value),
      postalCodes: postalRows.map((r) => r.value),
    };
  }

  async listLogsForPatient(
    patientId: string,
    page: number,
    pageSize: number,
  ): Promise<{
    logs: PatientLogDbRow[];
    recordingsByLogId: Map<string, RecordingDbRow[]>;
    total: number;
  }> {
    const offset = (page - 1) * pageSize;

    const countRows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(patientLogs)
      .where(eq(patientLogs.patientId, patientId));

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
      .where(eq(patientLogs.patientId, patientId))
      .orderBy(desc(patientLogs.clientCreatedAt))
      .limit(pageSize)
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
