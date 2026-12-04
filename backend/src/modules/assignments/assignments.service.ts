import type { AssignmentResultData } from '@healthcare/contracts';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { appError, notFound } from '../../shared/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.service.js';
import { toPatientDto } from '../patients/patients.service.js';
import type { AssignmentsRepository } from './assignments.repository.js';

export class AssignmentsService {
  constructor(
    private readonly repo: AssignmentsRepository,
    private readonly audit: AuditService,
  ) {}

  async assignPatients(
    actorUserId: string,
    patientIds: string[],
    healthWorkerId: string,
    meta: RequestMeta,
  ): Promise<AssignmentResultData> {
    const target = await this.repo.findUserById(healthWorkerId);
    if (!target) {
      throw notFound('Health worker not found');
    }
    if (target.accessLevel !== AccessLevel.HEALTH_WORKER) {
      throw appError('INVALID_ASSIGNEE_ROLE');
    }
    if (!target.isActive) {
      throw appError('WORKER_INACTIVE');
    }

    const updatedRows = await this.repo.bulkSetAssignment(patientIds, healthWorkerId);
    const uniqueIds = Array.from(new Set(patientIds));

    await this.audit.log({
      actorUserId,
      action: 'patients.assigned',
      entityType: 'user',
      entityId: healthWorkerId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        count: updatedRows.length,
        patientIds: uniqueIds,
      },
    });

    return {
      updatedCount: updatedRows.length,
      patients: updatedRows.map(toPatientDto),
    };
  }

  async unassignPatients(
    actorUserId: string,
    patientIds: string[],
    meta: RequestMeta,
  ): Promise<AssignmentResultData> {
    const updatedRows = await this.repo.bulkSetAssignment(patientIds, null);
    const uniqueIds = Array.from(new Set(patientIds));

    await this.audit.log({
      actorUserId,
      action: 'patients.unassigned',
      entityType: 'patient_batch',
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        count: updatedRows.length,
        patientIds: uniqueIds,
      },
    });

    return {
      updatedCount: updatedRows.length,
      patients: updatedRows.map(toPatientDto),
    };
  }
}
