import { describe, expect, it, vi } from 'vitest';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import type { AuditService } from '../audit/audit.service.js';
import type { AssignmentsRepository } from './assignments.repository.js';
import { AssignmentsService } from './assignments.service.js';

describe('AssignmentsService unit tests', () => {
  const actorId = '01950000-0000-7000-8000-000000000101';
  const workerId = '01950000-0000-7000-8000-000000000201';
  const patientIds = ['01950000-0000-7000-8100-000000000001'];

  it('rejects assigning to an admin user with INVALID_ASSIGNEE_ROLE (422)', async () => {
    const repo: Partial<AssignmentsRepository> = {
      findUserById: vi.fn().mockResolvedValue({
        id: workerId,
        accessLevel: AccessLevel.ADMINISTRATOR,
        isActive: true,
      }),
    };
    const audit: Partial<AuditService> = { log: vi.fn() };
    const service = new AssignmentsService(repo as AssignmentsRepository, audit as AuditService);

    await expect(
      service.assignPatients(actorId, patientIds, workerId, { ip: null, userAgent: null }),
    ).rejects.toMatchObject({ code: 'INVALID_ASSIGNEE_ROLE', statusCode: 422 });
  });

  it('rejects assigning to an inactive worker with WORKER_INACTIVE (409)', async () => {
    const repo: Partial<AssignmentsRepository> = {
      findUserById: vi.fn().mockResolvedValue({
        id: workerId,
        accessLevel: AccessLevel.HEALTH_WORKER,
        isActive: false,
      }),
    };
    const audit: Partial<AuditService> = { log: vi.fn() };
    const service = new AssignmentsService(repo as AssignmentsRepository, audit as AuditService);

    await expect(
      service.assignPatients(actorId, patientIds, workerId, { ip: null, userAgent: null }),
    ).rejects.toMatchObject({ code: 'WORKER_INACTIVE', statusCode: 409 });
  });
});
