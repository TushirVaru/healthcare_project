import type {
  AdminLogListQuery,
  CreatePatientLogRequest,
  PatientLogDto,
} from '@healthcare/contracts';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { appError, notFound } from '../../shared/errors.js';
import type { AuthUser } from '../../shared/types.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.service.js';
import { toPatientLogDto } from './patient-log.mapper.js';
import type { PatientLogsRepository } from './patient-logs.repository.js';

async function reverseGeocodeAddress(lat: number, lon: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&format=json&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'HealthcareLoggingApp/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string };
    const text = typeof data.display_name === 'string' ? data.display_name.trim() : '';
    return text.length > 0 ? text.slice(0, 500) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export class PatientLogsService {
  constructor(
    private readonly repo: PatientLogsRepository,
    private readonly audit: AuditService,
  ) {}

  async createOrGetIdempotent(
    actor: AuthUser,
    input: CreatePatientLogRequest,
    meta: RequestMeta,
  ): Promise<{ created: boolean; log: PatientLogDto }> {
    const patient = await this.repo.findPatientOwnership(input.patientId);
    if (!patient) {
      throw notFound('Patient not found');
    }

    if (actor.accessLevel > AccessLevel.ADMINISTRATOR && patient.assignedWorkerId !== actor.id) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }

    const existingBefore = await this.repo.findLogByIdWithRecordings(input.id);
    if (existingBefore) {
      if (
        existingBefore.log.patientId !== input.patientId ||
        (actor.accessLevel > AccessLevel.ADMINISTRATOR &&
          existingBefore.log.healthWorkerId !== actor.id)
      ) {
        throw appError('LOG_ALREADY_EXISTS');
      }
      return {
        created: false,
        log: toPatientLogDto(existingBefore.log, existingBefore.recordings),
      };
    }

    const locationAddress = input.location.address?.trim() || null;

    try {
      await this.repo.insertLog({
        id: input.id,
        patientId: input.patientId,
        healthWorkerId: actor.id,
        notes: input.notes ?? null,
        spo2Percent: input.spo2Percent ?? null,
        bpSystolicMmHg: input.bpSystolicMmHg ?? null,
        bpDiastolicMmHg: input.bpDiastolicMmHg ?? null,
        heartRateBpm: input.heartRateBpm ?? null,
        bloodGlucoseMmolL: input.bloodGlucoseMmolL ?? null,
        isUrgent: input.isUrgent,
        followUpRequired: input.followUpRequired,
        followUpDate: input.followUpRequired ? (input.followUpDate ?? null) : null,
        latitude: input.location.latitude,
        longitude: input.location.longitude,
        locationAccuracyM: input.location.accuracyM,
        locationCapturedAt: input.location.capturedAt ? new Date(input.location.capturedAt) : null,
        locationStatus: input.location.status,
        locationIsMocked: input.location.isMocked,
        locationAddress,
        clientCreatedAt: new Date(input.clientCreatedAt),
      });
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
        const afterRace = await this.repo.findLogByIdWithRecordings(input.id);
        if (afterRace) {
          if (
            afterRace.log.patientId !== input.patientId ||
            (actor.accessLevel > AccessLevel.ADMINISTRATOR &&
              afterRace.log.healthWorkerId !== actor.id)
          ) {
            throw appError('LOG_ALREADY_EXISTS');
          }
          return {
            created: false,
            log: toPatientLogDto(afterRace.log, afterRace.recordings),
          };
        }
      }
      throw err;
    }

    await this.audit.log({
      actorUserId: actor.id,
      action: 'log.created',
      entityType: 'patient_log',
      entityId: input.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        patientId: input.patientId,
        isUrgent: input.isUrgent,
      },
    });

    const createdRow = await this.repo.findLogByIdWithRecordings(input.id);
    if (!createdRow) {
      throw notFound('Created log could not be reloaded');
    }

    if (
      !locationAddress &&
      input.location.latitude !== null &&
      input.location.longitude !== null &&
      typeof this.repo.updateLocationAddress === 'function'
    ) {
      const lat = input.location.latitude;
      const lon = input.location.longitude;
      void reverseGeocodeAddress(lat, lon)
        .then((addr) => {
          if (addr) return this.repo.updateLocationAddress(input.id, addr);
        })
        .catch(() => undefined);
    }

    return {
      created: true,
      log: toPatientLogDto(createdRow.log, createdRow.recordings),
    };
  }

  async getLogById(logId: string, actor: AuthUser, meta?: RequestMeta): Promise<PatientLogDto> {
    const found = await this.repo.findLogByIdWithRecordings(logId);
    if (!found) {
      throw notFound('Patient log not found');
    }

    if (
      actor.accessLevel > AccessLevel.ADMINISTRATOR &&
      found.log.healthWorkerId !== actor.id &&
      found.log.assignedWorkerId !== actor.id
    ) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }

    if (actor.accessLevel <= AccessLevel.ADMINISTRATOR && meta) {
      await this.audit.log({
        actorUserId: actor.id,
        action: 'report.log.viewed',
        entityType: 'patient_log',
        entityId: logId,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    }

    return toPatientLogDto(found.log, found.recordings);
  }

  async listAdminLogs(
    query: AdminLogListQuery,
  ): Promise<{ items: PatientLogDto[]; page: number; pageSize: number; total: number }> {
    const { logs, recordingsByLogId, total } = await this.repo.listAdminLogs(query);
    return {
      items: logs.map((log) => toPatientLogDto(log, recordingsByLogId.get(log.id) ?? [])),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }
}
