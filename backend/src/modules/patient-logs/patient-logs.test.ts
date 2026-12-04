import { describe, expect, it, vi } from 'vitest';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { LocationStatus } from '../../shared/constants/codes.js';
import type { AuditService } from '../audit/audit.service.js';
import type { PatientLogsRepository } from './patient-logs.repository.js';
import { PatientLogsService } from './patient-logs.service.js';

describe('PatientLogsService unit tests', () => {
  const worker = {
    id: '01950000-0000-7000-8000-000000000201',
    accessLevel: AccessLevel.HEALTH_WORKER,
  };
  const patientId = '01950000-0000-7000-8100-000000000001';
  const logId = '01950000-0000-7000-8200-000000000001';

  it('rejects creating a log for a patient assigned to another worker', async () => {
    const repo: Partial<PatientLogsRepository> = {
      findPatientOwnership: vi.fn().mockResolvedValue({
        id: patientId,
        assignedWorkerId: '01950000-0000-7000-8000-000000000202',
      }),
    };
    const service = new PatientLogsService(
      repo as PatientLogsRepository,
      { log: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.createOrGetIdempotent(
        worker,
        {
          id: logId,
          patientId,
          clientCreatedAt: '2026-12-03T08:00:00Z',
          isUrgent: false,
          followUpRequired: false,
          location: {
            latitude: 12.93,
            longitude: 77.62,
            accuracyM: 10,
            capturedAt: '2026-12-03T08:00:00Z',
            status: LocationStatus.OK,
            isMocked: false,
          },
        },
        { ip: null, userAgent: null },
      ),
    ).rejects.toMatchObject({ code: 'PATIENT_NOT_ASSIGNED', statusCode: 403 });
  });

  it('throws LOG_ALREADY_EXISTS if client reuses an existing log UUID for a different patient', async () => {
    const repo: Partial<PatientLogsRepository> = {
      findPatientOwnership: vi.fn().mockResolvedValue({
        id: patientId,
        assignedWorkerId: worker.id,
      }),
      findLogByIdWithRecordings: vi.fn().mockResolvedValue({
        log: {
          id: logId,
          patientId: '01950000-0000-7000-8100-000000000999',
          healthWorkerId: worker.id,
          assignedWorkerId: worker.id,
        },
        recordings: [],
      }),
    };
    const service = new PatientLogsService(
      repo as PatientLogsRepository,
      { log: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.createOrGetIdempotent(
        worker,
        {
          id: logId,
          patientId,
          clientCreatedAt: '2026-12-03T08:00:00Z',
          isUrgent: false,
          followUpRequired: false,
          location: {
            latitude: 12.93,
            longitude: 77.62,
            accuracyM: 10,
            capturedAt: '2026-12-03T08:00:00Z',
            status: LocationStatus.OK,
            isMocked: false,
          },
        },
        { ip: null, userAgent: null },
      ),
    ).rejects.toMatchObject({ code: 'LOG_ALREADY_EXISTS', statusCode: 409 });
  });
});
