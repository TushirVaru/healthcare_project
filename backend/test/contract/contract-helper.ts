import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  AccessLevel,
  ERROR_CATALOGUE,
  errorEnvelopeSchema,
  PatientSex,
  type ErrorCode,
} from '@healthcare/contracts';
import argon2 from 'argon2';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { expect } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createDb, type Database } from '../../src/db/client.js';
import {
  accessLevels,
  auditEvents,
  patientLogs,
  patients,
  recordings,
  refreshTokens,
  users,
} from '../../src/db/schema/index.js';
import { LocalStorageAdapter } from '../../src/storage/local-storage.js';
import { TEST_ENV } from '../helpers/build-test-app.js';

export interface ContractContext {
  pool: Pool;
  db: Database;
  app: FastifyInstance;
  storageDir: string;
  adminId: string;
  adminPhone: string;
  workerAId: string;
  workerAPhone: string;
  workerBId: string;
  workerBPhone: string;
  password: string;
  patient1Id: string;
  patient2Id: string;
  adminToken: string;
  workerAToken: string;
  workerBToken: string;
  cleanup: () => Promise<void>;
}

export function assertValidErrorEnvelope(body: unknown, expectedCode?: ErrorCode): void {
  const parsed = errorEnvelopeSchema.parse(body);
  expect(Array.isArray(parsed.error.details)).toBe(true);
  expect(parsed.error.requestId.length).toBeGreaterThan(0);
  expect(parsed.error.code in ERROR_CATALOGUE).toBe(true);
  if (expectedCode) {
    expect(parsed.error.code).toBe(expectedCode);
  }
}

export async function createContractContext(ipPrefix = '10.20.0'): Promise<ContractContext> {
  const dbUrl = process.env.DATABASE_URL_TEST!;
  const pool = new Pool({ connectionString: dbUrl });
  const db = createDb(pool);
  const storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hc-contract-'));
  const env = { ...TEST_ENV, DATABASE_URL: dbUrl, STORAGE_DIR: storageDir };
  const storage = new LocalStorageAdapter({
    rootDir: storageDir,
    signingSecret: env.STORAGE_SIGNING_SECRET,
    publicApiBase: env.PUBLIC_API_BASE,
  });
  await storage.ensureRootDir();
  const app = await buildApp({ env, db: { pool }, storage });

  await db.delete(recordings);
  await db.delete(patientLogs);
  await db.delete(patients);
  await db.delete(refreshTokens);
  await db.delete(auditEvents);
  await db.delete(users);

  await db
    .insert(accessLevels)
    .values([
      {
        level: AccessLevel.ADMINISTRATOR,
        title: 'Administrator',
        description: 'Manages health workers; views all reports',
      },
      {
        level: AccessLevel.HEALTH_WORKER,
        title: 'Health Worker',
        description: 'Logs patients, checkups and voice/video notes in the field',
      },
    ])
    .onConflictDoNothing();

  const password = 'ContractPass123!';
  const hash = await argon2.hash(password, { type: argon2.argon2id });

  const adminId = uuidv7();
  const workerAId = uuidv7();
  const workerBId = uuidv7();
  const rand = () => String(Math.floor(1_000_000 + Math.random() * 8_999_999));
  const adminPhone = `+91950${rand()}`;
  const workerAPhone = `+91951${rand()}`;
  const workerBPhone = `+91952${rand()}`;

  await db.insert(users).values([
    {
      id: adminId,
      accessLevel: AccessLevel.ADMINISTRATOR,
      fullName: 'Ravi Contract Admin',
      phone: adminPhone,
      passwordHash: hash,
      mustChangePassword: false,
      isActive: true,
    },
    {
      id: workerAId,
      accessLevel: AccessLevel.HEALTH_WORKER,
      fullName: 'Asha Contract Worker',
      phone: workerAPhone,
      passwordHash: hash,
      mustChangePassword: false,
      isActive: true,
    },
    {
      id: workerBId,
      accessLevel: AccessLevel.HEALTH_WORKER,
      fullName: 'Meera Contract Worker',
      phone: workerBPhone,
      passwordHash: hash,
      mustChangePassword: false,
      isActive: true,
    },
  ]);

  const patient1Id = uuidv7();
  const patient2Id = uuidv7();
  await db.insert(patients).values([
    {
      id: patient1Id,
      fullName: 'Lakshmi Contract',
      ageYears: 48,
      sex: PatientSex.FEMALE,
      phone: `+91941${rand()}`,
      addressLine: '10 4th Cross',
      locality: 'Koramangala',
      city: 'Bengaluru',
      postalCode: '560034',
      assignedWorkerId: workerAId,
    },
    {
      id: patient2Id,
      fullName: 'Ramesh Contract',
      ageYears: 52,
      sex: PatientSex.MALE,
      phone: `+91942${rand()}`,
      addressLine: '22 100ft Rd',
      locality: 'Indiranagar',
      city: 'Bengaluru',
      postalCode: '560038',
      assignedWorkerId: null,
    },
  ]);

  const login = async (phone: string, remoteAddress: string): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress,
      payload: { phone, password },
    });
    return res.json().data.accessToken as string;
  };

  const [adminToken, workerAToken, workerBToken] = await Promise.all([
    login(adminPhone, `${ipPrefix}.1`),
    login(workerAPhone, `${ipPrefix}.2`),
    login(workerBPhone, `${ipPrefix}.3`),
  ]);

  return {
    pool,
    db,
    app,
    storageDir,
    adminId,
    adminPhone,
    workerAId,
    workerAPhone,
    workerBId,
    workerBPhone,
    password,
    patient1Id,
    patient2Id,
    adminToken,
    workerAToken,
    workerBToken,
    cleanup: async () => {
      await db.delete(recordings);
      await db.delete(patientLogs);
      await db.delete(patients);
      await db.delete(refreshTokens);
      await db.delete(auditEvents);
      await db.delete(users);
      await app.close();
      await fs.rm(storageDir, { recursive: true, force: true });
    },
  };
}
