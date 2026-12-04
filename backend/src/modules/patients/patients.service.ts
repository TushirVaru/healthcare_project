import type {
  AdminPatientListQuery,
  MePatientListQuery,
  PatientDto,
  PatientFiltersData,
  PatientLogDto,
  PatientSexValue,
} from '@healthcare/contracts';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { appError, notFound } from '../../shared/errors.js';
import type { AuthUser } from '../../shared/types.js';
import { toPatientLogDto } from '../patient-logs/patient-log.mapper.js';
import type { PatientDbRow, PatientsRepository } from './patients.repository.js';

export function toPatientDto(row: PatientDbRow): PatientDto {
  return {
    id: row.id,
    fullName: row.fullName,
    ageYears: row.ageYears,
    sex: row.sex as PatientSexValue,
    phone: row.phone,
    addressLine: row.addressLine,
    locality: row.locality,
    city: row.city,
    postalCode: row.postalCode,
    assignedWorkerId: row.assignedWorkerId,
    assignedWorker:
      row.assignedWorkerId && row.workerFullName !== null && row.workerPhone !== null
        ? {
            id: row.assignedWorkerId,
            fullName: row.workerFullName,
            phone: row.workerPhone,
            isActive: Boolean(row.workerIsActive),
          }
        : null,
    lastLogAt:
      row.lastLogAt instanceof Date
        ? row.lastLogAt.toISOString()
        : row.lastLogAt
          ? new Date(row.lastLogAt).toISOString()
          : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PatientsService {
  constructor(private readonly repo: PatientsRepository) {}

  async listAdminPatients(
    query: AdminPatientListQuery,
  ): Promise<{ items: PatientDto[]; page: number; pageSize: number; total: number }> {
    const { rows, total } = await this.repo.listAdminPatients(query);
    return {
      items: rows.map(toPatientDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async getFilterFacets(): Promise<PatientFiltersData> {
    return this.repo.getFilterFacets();
  }

  async listMyPatients(
    workerId: string,
    query: MePatientListQuery,
  ): Promise<{ items: PatientDto[]; page: number; pageSize: number; total: number }> {
    const { rows, total } = await this.repo.listWorkerPatients({
      workerId,
      ...query,
    });
    return {
      items: rows.map(toPatientDto),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  private async ensureAccessiblePatient(patientId: string, actor: AuthUser): Promise<PatientDbRow> {
    const patient = await this.repo.findPatientById(patientId);
    if (!patient) {
      throw notFound('Patient not found');
    }
    if (actor.accessLevel > AccessLevel.ADMINISTRATOR && patient.assignedWorkerId !== actor.id) {
      throw appError('PATIENT_NOT_ASSIGNED');
    }
    return patient;
  }

  async getPatient(patientId: string, actor: AuthUser): Promise<PatientDto> {
    const patient = await this.ensureAccessiblePatient(patientId, actor);
    return toPatientDto(patient);
  }

  async getPatientLogs(
    patientId: string,
    actor: AuthUser,
    pagination: { page: number; pageSize: number },
  ): Promise<{ items: PatientLogDto[]; page: number; pageSize: number; total: number }> {
    await this.ensureAccessiblePatient(patientId, actor);
    const { logs, recordingsByLogId, total } = await this.repo.listLogsForPatient(
      patientId,
      pagination.page,
      pagination.pageSize,
    );

    return {
      items: logs.map((log) => toPatientLogDto(log, recordingsByLogId.get(log.id) ?? [])),
      page: pagination.page,
      pageSize: pagination.pageSize,
      total,
    };
  }
}
