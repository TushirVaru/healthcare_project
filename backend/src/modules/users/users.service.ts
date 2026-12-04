import crypto from 'node:crypto';
import type {
  CreateWorkerData,
  CreateWorkerRequest,
  WorkerListQuery,
  WorkerStatus,
  WorkerSummary,
} from '@healthcare/contracts';
import argon2 from 'argon2';
import { v7 as uuidv7 } from 'uuid';
import { conflict, notFound } from '../../shared/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../auth/auth.service.js';
import type { UsersRepository, WorkerRow } from './users.repository.js';

export function toWorkerSummary(row: WorkerRow): WorkerSummary {
  return {
    id: row.id,
    fullName: row.fullName,
    phone: row.phone,
    accessLevel: row.accessLevel,
    accessTitle: row.accessTitle,
    isActive: row.isActive,
    status: row.isActive ? 'active' : 'inactive',
    mustChangePassword: row.mustChangePassword,
    assignedPatientCount: row.assignedPatientCount,
    logCount: row.logCount,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export class UsersService {
  constructor(
    private readonly repo: UsersRepository,
    private readonly audit: AuditService,
  ) {}

  async listWorkers(
    query: WorkerListQuery,
  ): Promise<{ items: WorkerSummary[]; page: number; pageSize: number; total: number }> {
    const { rows, total } = await this.repo.listWorkers(query);
    return {
      items: rows.map(toWorkerSummary),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async getWorker(workerId: string): Promise<WorkerSummary> {
    const row = await this.repo.findWorkerById(workerId);
    if (!row) {
      throw notFound('Health worker not found');
    }
    return toWorkerSummary(row);
  }

  async createWorker(
    actorUserId: string,
    input: CreateWorkerRequest,
    meta: RequestMeta,
  ): Promise<CreateWorkerData> {
    const existing = await this.repo.findAnyUserByPhone(input.phone);
    if (existing) {
      throw conflict('A user with that phone number already exists');
    }

    const temporaryPassword =
      input.temporaryPassword ?? `${crypto.randomBytes(9).toString('base64url')}!1A`;
    const passwordHash = await argon2.hash(temporaryPassword, { type: argon2.argon2id });
    const workerId = uuidv7();

    await this.repo.insertWorker({
      id: workerId,
      fullName: input.fullName,
      phone: input.phone,
      passwordHash,
      createdBy: actorUserId,
    });

    await this.audit.log({
      actorUserId,
      action: 'worker.created',
      entityType: 'user',
      entityId: workerId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata: { phone: input.phone },
    });

    const worker = await this.getWorker(workerId);
    return {
      worker,
      temporaryPassword,
    };
  }

  async updateWorkerStatus(
    actorUserId: string,
    workerId: string,
    status: WorkerStatus,
    meta: RequestMeta,
  ): Promise<WorkerSummary> {
    const existing = await this.repo.findWorkerById(workerId);
    if (!existing) {
      throw notFound('Health worker not found');
    }

    const isActive = status === 'active';
    await this.repo.updateWorkerStatus(workerId, isActive);

    await this.audit.log({
      actorUserId,
      action: isActive ? 'worker.activated' : 'worker.deactivated',
      entityType: 'user',
      entityId: workerId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return this.getWorker(workerId);
  }
}
