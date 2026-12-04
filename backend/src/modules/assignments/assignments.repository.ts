import { eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { patients, users } from '../../db/schema/index.js';
import { notFound } from '../../shared/errors.js';
import { PatientsRepository, type PatientDbRow } from '../patients/patients.repository.js';

export interface AssigneeUserRow {
  id: string;
  accessLevel: number;
  isActive: boolean;
}

export class AssignmentsRepository {
  private readonly patientsRepo: PatientsRepository;

  constructor(private readonly db: Database) {
    this.patientsRepo = new PatientsRepository(db);
  }

  async findUserById(userId: string): Promise<AssigneeUserRow | null> {
    const rows = await this.db
      .select({
        id: users.id,
        accessLevel: users.accessLevel,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return rows[0] ?? null;
  }

  async bulkSetAssignment(
    patientIds: string[],
    healthWorkerId: string | null,
  ): Promise<PatientDbRow[]> {
    const uniqueIds = Array.from(new Set(patientIds));

    await this.db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(inArray(patients.id, uniqueIds))
        .for('update');

      if (existing.length !== uniqueIds.length) {
        const foundSet = new Set(existing.map((r) => r.id));
        const missing = uniqueIds.filter((id) => !foundSet.has(id));
        throw notFound('One or more patients were not found', [{ path: 'patientIds', missing }]);
      }

      await tx
        .update(patients)
        .set({ assignedWorkerId: healthWorkerId })
        .where(inArray(patients.id, uniqueIds));
    });

    return this.patientsRepo.findPatientsByIds(uniqueIds);
  }
}
