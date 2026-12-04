import type { Database } from '../../db/client.js';
import { insertAuditEvent, type CreateAuditEventInput, type DbOrTx } from './audit.repository.js';

export class AuditService {
  constructor(private readonly db: Database) {}

  async log(input: CreateAuditEventInput, tx?: DbOrTx): Promise<void> {
    await insertAuditEvent(tx ?? this.db, input);
  }
}
