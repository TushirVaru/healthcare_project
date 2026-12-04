import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service.js';
import type { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

describe('UsersService unit tests', () => {
  it('throws CONFLICT when creating a worker with an already registered phone', async () => {
    const repo: Partial<UsersRepository> = {
      findAnyUserByPhone: vi.fn().mockResolvedValue({ id: 'existing-id' }),
    };
    const service = new UsersService(
      repo as UsersRepository,
      { log: vi.fn() } as unknown as AuditService,
    );

    await expect(
      service.createWorker(
        '01950000-0000-7000-8000-000000000101',
        { fullName: 'Duplicate Worker', phone: '+919900000011' },
        { ip: null, userAgent: null },
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });
  });
});
