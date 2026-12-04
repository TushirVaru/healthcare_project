import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { Pool } from 'pg';
import { z } from 'zod';
import { env } from '../config/env.js';
import { createDb } from '../db/client.js';
import { accessLevels, patientLogs, patients, users } from '../db/schema/index.js';
import { AccessLevel } from '../shared/constants/access-levels.js';

const demoUserSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().email().nullable(),
  accessLevel: z.number().int(),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
});

const demoPatientSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(1),
  ageYears: z.number().int().min(0).max(130),
  sex: z.number().int(),
  phone: z.string().nullable(),
  addressLine: z.string().min(1),
  locality: z.string().min(1),
  city: z.string().min(1),
  postalCode: z.string().min(1),
  assignedWorkerId: z.string().uuid().nullable(),
});

const demoLogSchema = z.object({
  id: z.string().uuid(),
  patientId: z.string().uuid(),
  healthWorkerId: z.string().uuid(),
  notes: z.string().nullable(),
  spo2Percent: z.number().int().nullable(),
  bpSystolicMmHg: z.number().int().nullable(),
  bpDiastolicMmHg: z.number().int().nullable(),
  heartRateBpm: z.number().int().nullable(),
  bloodGlucoseMmolL: z.number().nullable(),
  isUrgent: z.boolean(),
  followUpRequired: z.boolean(),
  followUpDate: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  locationAccuracyM: z.number().nullable(),
  locationCapturedAt: z.string().nullable(),
  locationStatus: z.number().int(),
  locationIsMocked: z.boolean(),
  clientCreatedAt: z.string(),
});

const demoFixtureSchema = z.object({
  users: z.array(demoUserSchema),
  patients: z.array(demoPatientSchema),
  patientLogs: z.array(demoLogSchema),
});

const ACCESS_LEVEL_ROWS = [
  {
    level: AccessLevel.SUPER_ADMINISTRATOR,
    title: 'Super Administrator',
    description: 'Future: manages administrators and system settings',
  },
  {
    level: AccessLevel.ADMINISTRATOR,
    title: 'Administrator',
    description: 'Manages health workers; views all reports',
  },
  {
    level: AccessLevel.SUPERVISOR,
    title: 'Supervisor',
    description: 'Future: oversees a subset of health workers',
  },
  {
    level: AccessLevel.HEALTH_WORKER,
    title: 'Health Worker',
    description: 'Logs patients, checkups and voice/video notes in the field',
  },
] as const;

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run demo seed in production.');
    process.exit(1);
  }

  const workerPassword = env.DEMO_WORKER_PASSWORD;
  const adminPassword = env.DEMO_ADMIN_PASSWORD;
  if (!workerPassword || !adminPassword) {
    console.error('DEMO_WORKER_PASSWORD and DEMO_ADMIN_PASSWORD must be set in .env');
    process.exit(1);
  }

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const fixturePath = path.join(scriptDir, 'fixtures', 'demo-data.json');
  const raw = JSON.parse(await fs.readFile(fixturePath, 'utf8')) as unknown;
  const fixture = demoFixtureSchema.parse(raw);

  const [workerHash, adminHash] = await Promise.all([
    argon2.hash(workerPassword, { type: argon2.argon2id }),
    argon2.hash(adminPassword, { type: argon2.argon2id }),
  ]);

  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const db = createDb(pool);

  try {
    await db.transaction(async (tx) => {
      for (const row of ACCESS_LEVEL_ROWS) {
        await tx
          .insert(accessLevels)
          .values(row)
          .onConflictDoUpdate({
            target: accessLevels.level,
            set: { title: row.title, description: row.description },
          });
      }

      for (const u of fixture.users) {
        const isAdmin = u.accessLevel <= AccessLevel.ADMINISTRATOR;
        await tx
          .insert(users)
          .values({
            id: u.id,
            accessLevel: u.accessLevel,
            fullName: u.fullName,
            phone: u.phone,
            email: u.email,
            passwordHash: isAdmin ? adminHash : workerHash,
            mustChangePassword: u.mustChangePassword,
            isActive: u.isActive,
          })
          .onConflictDoNothing({ target: users.id });
      }

      for (const p of fixture.patients) {
        await tx
          .insert(patients)
          .values({
            id: p.id,
            fullName: p.fullName,
            ageYears: p.ageYears,
            sex: p.sex,
            phone: p.phone,
            addressLine: p.addressLine,
            locality: p.locality,
            city: p.city,
            postalCode: p.postalCode,
            assignedWorkerId: p.assignedWorkerId,
          })
          .onConflictDoNothing({ target: patients.id });
      }

      for (const l of fixture.patientLogs) {
        await tx
          .insert(patientLogs)
          .values({
            id: l.id,
            patientId: l.patientId,
            healthWorkerId: l.healthWorkerId,
            notes: l.notes,
            spo2Percent: l.spo2Percent,
            bpSystolicMmHg: l.bpSystolicMmHg,
            bpDiastolicMmHg: l.bpDiastolicMmHg,
            heartRateBpm: l.heartRateBpm,
            bloodGlucoseMmolL: l.bloodGlucoseMmolL,
            isUrgent: l.isUrgent,
            followUpRequired: l.followUpRequired,
            followUpDate: l.followUpDate,
            latitude: l.latitude,
            longitude: l.longitude,
            locationAccuracyM: l.locationAccuracyM,
            locationCapturedAt: l.locationCapturedAt ? new Date(l.locationCapturedAt) : null,
            locationStatus: l.locationStatus,
            locationIsMocked: l.locationIsMocked,
            clientCreatedAt: new Date(l.clientCreatedAt),
          })
          .onConflictDoNothing({ target: patientLogs.id });
      }
    });

    console.log(
      `Demo seed complete (${fixture.users.length} users, ${fixture.patients.length} patients, ${fixture.patientLogs.length} logs).`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
