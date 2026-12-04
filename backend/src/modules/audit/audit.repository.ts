import { auditEvents } from '../../db/schema/index.js';
import type { Database } from '../../db/client.js';

export type DbOrTx = Pick<Database, 'insert'>;

export interface CreateAuditEventInput {
  actorUserId: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

export async function insertAuditEvent(db: DbOrTx, input: CreateAuditEventInput): Promise<void> {
  await db.insert(auditEvents).values({
    actorUserId: input.actorUserId,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
    metadata: input.metadata ?? {},
  });
}
