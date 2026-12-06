import argon2 from 'argon2';
import { Pool } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { env } from '../config/env.js';
import { createDb } from '../db/client.js';
import { accessLevels, patients, users } from '../db/schema/index.js';
import { AccessLevel } from '../shared/constants/access-levels.js';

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

const WORKER_NAMES = [
  'Asha Devi',
  'Sunita Verma',
  'Meera Nair',
  'Kiran Patel',
  'Priya Sharma',
];

const LOCALITIES = [
  { locality: 'Sector 11', city: 'Gandhinagar', postalCode: '382011' },
  { locality: 'Sector 21', city: 'Gandhinagar', postalCode: '382021' },
  { locality: 'Kudasan', city: 'Gandhinagar', postalCode: '382421' },
  { locality: 'Sargasan', city: 'Gandhinagar', postalCode: '382421' },
  { locality: 'Adalaj', city: 'Gandhinagar', postalCode: '382421' },
];

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun',
  'Reyansh', 'Muhammad', 'Sai', 'Arnav', 'Ayaan',
  'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Pari',
  'Kiara', 'Myra', 'Riya', 'Navya', 'Ira',
  'Rohan', 'Karan', 'Vikram', 'Nikhil', 'Suresh',
  'Ramesh', 'Mahesh', 'Rajesh', 'Dinesh', 'Ganesh',
  'Lakshmi', 'Kavita', 'Geeta', 'Sita', 'Radha',
  'Kamala', 'Shanthi', 'Pushpa', 'Usha', 'Rekha',
  'Mohan', 'Harish', 'Girish', 'Arvind', 'Prakash',
  'Deepa', 'Savitha', 'Padma', 'Bhavani', 'Vijaya',
];

const LAST_NAMES = [
  'Patel', 'Shah', 'Sharma', 'Verma', 'Nair',
  'Reddy', 'Rao', 'Kulkarni', 'Joshi', 'Mehta',
];

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const db = createDb(pool);

  const adminPassword = env.DEMO_ADMIN_PASSWORD ?? env.BOOTSTRAP_ADMIN_PASSWORD ?? 'Admin@Demo123!';
  const workerPassword = env.DEMO_WORKER_PASSWORD ?? 'Worker@Demo123!';
  const adminHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
  const workerHash = await argon2.hash(workerPassword, { type: argon2.argon2id });

  try {
    // 1. Empty whole database
    await pool.query(
      'TRUNCATE TABLE recordings, patient_logs, patient_requests, patients, refresh_tokens, audit_events, users RESTART IDENTITY CASCADE;',
    );

    // 2. Ensure access_levels
    for (const row of ACCESS_LEVEL_ROWS) {
      await db.insert(accessLevels).values(row).onConflictDoNothing();
    }

    // 3. Seed 1 Administrator
    const adminId = uuidv7();
    await db.insert(users).values({
      id: adminId,
      accessLevel: AccessLevel.ADMINISTRATOR,
      fullName: env.BOOTSTRAP_ADMIN_NAME ?? 'Ravi Kumar',
      username: 'admin',
      phone: '+919900000001',
      email: 'ravi.admin@demo.local',
      passwordHash: adminHash,
      mustChangePassword: false,
      isActive: true,
    });

    // 4. Seed 5 Health Workers
    const workerIds: string[] = [];
    for (let i = 0; i < 5; i++) {
      const id = uuidv7();
      workerIds.push(id);
      await db.insert(users).values({
        id,
        accessLevel: AccessLevel.HEALTH_WORKER,
        fullName: WORKER_NAMES[i]!,
        username: `worker${i + 1}`,
        phone: `+91990000001${i + 1}`,
        email: `worker${i + 1}@demo.local`,
        passwordHash: workerHash,
        mustChangePassword: false,
        isActive: true,
        managerId: adminId,
        createdBy: adminId,
      });
    }

    // 5. Seed 50 Patients (40 assigned evenly across 5 workers, 10 unassigned)
    for (let i = 0; i < 50; i++) {
      const loc = LOCALITIES[i % LOCALITIES.length]!;
      const fullName = `${FIRST_NAMES[i]!} ${LAST_NAMES[i % LAST_NAMES.length]!}`;
      const assignedWorkerId = i < 40 ? workerIds[i % 5]! : null;
      const phoneSuffix = String(i + 1).padStart(2, '0');

      await db.insert(patients).values({
        id: uuidv7(),
        fullName,
        ageYears: 18 + ((i * 7) % 65),
        sex: i % 2 === 0 ? 1 : 2,
        phone: `+9198200000${phoneSuffix}`,
        addressLine: `House ${101 + i}, Main Road`,
        locality: loc.locality,
        city: loc.city,
        postalCode: loc.postalCode,
        assignedWorkerId,
      });
    }

    console.log('Database reset & seeded: 1 admin, 5 workers, 50 patients (40 assigned, 10 unassigned).');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
