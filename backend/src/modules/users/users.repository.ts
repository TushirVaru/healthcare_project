import { and, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { accessLevels, refreshTokens, users } from '../../db/schema/index.js';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { conflict } from '../../shared/errors.js';

export interface WorkerRow {
  id: string;
  fullName: string;
  phone: string;
  accessLevel: number;
  accessTitle: string;
  isActive: boolean;
  mustChangePassword: boolean;
  assignedPatientCount: number;
  logCount: number;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface ListWorkersFilter {
  q?: string;
  status?: 'active' | 'inactive';
  page: number;
  pageSize: number;
}

export class UsersRepository {
  constructor(private readonly db: Database) {}

  async listWorkers(filter: ListWorkersFilter): Promise<{ rows: WorkerRow[]; total: number }> {
    const conditions: SQL[] = [eq(users.accessLevel, AccessLevel.HEALTH_WORKER)];
    if (filter.status === 'active') {
      conditions.push(eq(users.isActive, true));
    } else if (filter.status === 'inactive') {
      conditions.push(eq(users.isActive, false));
    }
    if (filter.q) {
      const pattern = `%${filter.q}%`;
      conditions.push(or(ilike(users.fullName, pattern), ilike(users.phone, pattern))!);
    }

    const whereClause = and(...conditions);
    const offset = (filter.page - 1) * filter.pageSize;

    const countRes = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(whereClause);

    const total = countRes[0]?.count ?? 0;

    const rows = await this.db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        accessLevel: users.accessLevel,
        accessTitle: accessLevels.title,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        assignedPatientCount: sql<number>`(SELECT count(*)::int FROM "patients" WHERE "patients"."assigned_worker_id" = "users"."id")`,
        logCount: sql<number>`(SELECT count(*)::int FROM "patient_logs" WHERE "patient_logs"."health_worker_id" = "users"."id")`,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(accessLevels, eq(accessLevels.level, users.accessLevel))
      .where(whereClause)
      .orderBy(desc(users.createdAt))
      .limit(filter.pageSize)
      .offset(offset);

    return { rows, total };
  }

  async findWorkerById(workerId: string): Promise<WorkerRow | null> {
    const rows = await this.db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        accessLevel: users.accessLevel,
        accessTitle: accessLevels.title,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
        assignedPatientCount: sql<number>`(SELECT count(*)::int FROM "patients" WHERE "patients"."assigned_worker_id" = "users"."id")`,
        logCount: sql<number>`(SELECT count(*)::int FROM "patient_logs" WHERE "patient_logs"."health_worker_id" = "users"."id")`,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(accessLevels, eq(accessLevels.level, users.accessLevel))
      .where(and(eq(users.id, workerId), eq(users.accessLevel, AccessLevel.HEALTH_WORKER)))
      .limit(1);

    return rows[0] ?? null;
  }

  async findAnyUserByPhone(phone: string): Promise<{ id: string } | null> {
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, phone))
      .limit(1);
    return rows[0] ?? null;
  }

  async insertWorker(input: {
    id: string;
    fullName: string;
    phone: string;
    passwordHash: string;
    createdBy: string;
  }): Promise<void> {
    try {
      await this.db.insert(users).values({
        id: input.id,
        accessLevel: AccessLevel.HEALTH_WORKER,
        fullName: input.fullName,
        phone: input.phone,
        passwordHash: input.passwordHash,
        mustChangePassword: true,
        isActive: true,
        managerId: input.createdBy,
        createdBy: input.createdBy,
      });
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
        throw conflict('A user with that phone number already exists');
      }
      throw err;
    }
  }

  async updateWorkerStatus(workerId: string, isActive: boolean): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ isActive }).where(eq(users.id, workerId));
      if (!isActive) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, workerId), isNull(refreshTokens.revokedAt)));
      }
    });
  }
}
