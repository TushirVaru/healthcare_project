import { describe, expect, it, vi } from 'vitest';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import type { PatientsRepository } from './patients.repository.js';
import { PatientsService } from './patients.service.js';

describe('PatientsService unit tests', () => {
  it('rejects worker access to an unassigned patient with PATIENT_NOT_ASSIGNED (403)', async () => {
    const repo: Partial<PatientsRepository> = {
      findPatientById: vi.fn().mockResolvedValue({
        id: '01950000-0000-7000-8100-000000000001',
        fullName: 'Lakshmi Narayanan',
        ageYears: 50,
        sex: 2,
        phone: '+919810010000',
        addressLine: '12 Main Rd',
        locality: 'Koramangala',
        city: 'Bengaluru',
        postalCode: '560034',
        assignedWorkerId: '01950000-0000-7000-8000-000000000202',
        workerFullName: 'Meera Nair',
        workerPhone: '+919900000012',
        workerIsActive: true,
        lastLogAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    };
    const service = new PatientsService(repo as PatientsRepository);

    await expect(
      service.getPatient('01950000-0000-7000-8100-000000000001', {
        id: '01950000-0000-7000-8000-000000000201',
        accessLevel: AccessLevel.HEALTH_WORKER,
      }),
    ).rejects.toMatchObject({ code: 'PATIENT_NOT_ASSIGNED', statusCode: 403 });
  });
});
