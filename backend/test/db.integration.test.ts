import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { Pool } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Database } from '../src/db/client.js';
import { accessLevels, patientLogs, patients, recordings, users } from '../src/db/schema/index.js';
import { AccessLevel } from '../src/shared/constants/access-levels.js';
import {
  LocationStatus,
  PatientSex,
  RecordingKind,
  RecordingUploadStatus,
} from '../src/shared/constants/codes.js';

const testDbUrl = process.env.DATABASE_URL_TEST;
const describeIfTestDb = testDbUrl ? describe : describe.skip;

describeIfTestDb('PostgreSQL integration via Drizzle (patient-centred schema)', () => {
  let pool: Pool;
  let db: Database;
  const createdUserIds: string[] = [];
  const createdPatientIds: string[] = [];
  const createdLogIds: string[] = [];
  const createdRecordingIds: string[] = [];

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDbUrl });
    db = createDb(pool);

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
  });

  afterAll(async () => {
    try {
      for (const id of createdRecordingIds) {
        await db.delete(recordings).where(eq(recordings.id, id));
      }
      for (const id of createdLogIds) {
        await db.delete(patientLogs).where(eq(patientLogs.id, id));
      }
      for (const id of createdPatientIds) {
        await db.delete(patients).where(eq(patients.id, id));
      }
      for (const id of createdUserIds) {
        await db.delete(users).where(eq(users.id, id));
      }
    } finally {
      await pool.end();
    }
  });

  it('inserts and reads back a worker, assigned patient, checkup log with vitals, and voice/video recordings', async () => {
    const workerId = uuidv7();
    const patientId = uuidv7();
    const logId = uuidv7();
    const voiceId = uuidv7();
    const videoId = uuidv7();
    const now = new Date();
    const phoneSuffix = String(Math.floor(1_000_000 + Math.random() * 8_999_999));

    createdUserIds.push(workerId);
    createdPatientIds.push(patientId);
    createdLogIds.push(logId);
    createdRecordingIds.push(voiceId, videoId);

    const passwordHash = await argon2.hash('temporary-integration-password', {
      type: argon2.argon2id,
    });

    await db.insert(users).values({
      id: workerId,
      accessLevel: AccessLevel.HEALTH_WORKER,
      fullName: 'Integration Worker',
      phone: `+91987${phoneSuffix}`,
      passwordHash,
    });

    await db.insert(patients).values({
      id: patientId,
      fullName: 'Sita Devi',
      ageYears: 45,
      sex: PatientSex.FEMALE,
      phone: `+91986${phoneSuffix}`,
      addressLine: '42B Main Lane',
      locality: 'Koramangala',
      city: 'Bengaluru',
      postalCode: '560034',
      assignedWorkerId: workerId,
    });

    await db.insert(patientLogs).values({
      id: logId,
      patientId,
      healthWorkerId: workerId,
      notes: 'Vitals normal',
      spo2Percent: 98,
      bpSystolicMmHg: 118,
      bpDiastolicMmHg: 76,
      heartRateBpm: 72,
      bloodGlucoseMmolL: 5.4,
      isUrgent: false,
      followUpRequired: false,
      followUpDate: null,
      latitude: 12.9352,
      longitude: 77.6245,
      locationAccuracyM: 8.5,
      locationCapturedAt: now,
      locationStatus: LocationStatus.OK,
      locationIsMocked: false,
      clientCreatedAt: now,
    });

    await db.insert(recordings).values([
      {
        id: voiceId,
        patientLogId: logId,
        healthWorkerId: workerId,
        kind: RecordingKind.VOICE,
        storageKey: `recordings/2026/12/${workerId}/${voiceId}.m4a`,
        mimeType: 'audio/mp4',
        durationMs: 12000,
        sizeBytes: 32000,
        sha256: 'a'.repeat(64),
        uploadStatus: RecordingUploadStatus.UPLOADED,
        uploadedAt: now,
        clientCreatedAt: now,
      },
      {
        id: videoId,
        patientLogId: logId,
        healthWorkerId: workerId,
        kind: RecordingKind.VIDEO,
        storageKey: `recordings/2026/12/${workerId}/${videoId}.mp4`,
        mimeType: 'video/mp4',
        durationMs: 15000,
        sizeBytes: 512000,
        sha256: 'b'.repeat(64),
        uploadStatus: RecordingUploadStatus.UPLOADED,
        uploadedAt: now,
        clientCreatedAt: now,
      },
    ]);

    const [savedPatient] = await db.select().from(patients).where(eq(patients.id, patientId));
    expect(savedPatient?.assignedWorkerId).toBe(workerId);

    const [savedLog] = await db.select().from(patientLogs).where(eq(patientLogs.id, logId));
    expect(savedLog?.spo2Percent).toBe(98);
    expect(savedLog?.bloodGlucoseMmolL).toBe(5.4);
  });

  it('rejects assigning a patient to an administrator via DB trigger', async () => {
    const adminId = uuidv7();
    const patientId = uuidv7();
    const phoneSuffix = String(Math.floor(1_000_000 + Math.random() * 8_999_999));

    createdUserIds.push(adminId);
    const passwordHash = await argon2.hash('temporary-admin-pass', { type: argon2.argon2id });

    await db.insert(users).values({
      id: adminId,
      accessLevel: AccessLevel.ADMINISTRATOR,
      fullName: 'Integration Admin',
      phone: `+91985${phoneSuffix}`,
      passwordHash,
    });

    await expect(
      db.insert(patients).values({
        id: patientId,
        fullName: 'Invalid Assignee Test',
        ageYears: 30,
        sex: PatientSex.MALE,
        addressLine: '1st Cross',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        postalCode: '560038',
        assignedWorkerId: adminId,
      }),
    ).rejects.toThrow();
  });
});
