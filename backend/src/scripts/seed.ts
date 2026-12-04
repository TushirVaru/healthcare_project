import argon2 from 'argon2';
import { and, eq } from 'drizzle-orm';
import { Pool } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { env } from '../config/env.js';
import { createDb } from '../db/client.js';
import { accessLevels, auditEvents, users } from '../db/schema/index.js';
import { AccessLevel } from '../shared/constants/access-levels.js';

const DEFAULT_EXAMPLE_PASSWORD = 'change-me-on-first-login';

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
  const adminName = env.BOOTSTRAP_ADMIN_NAME;
  const adminPhone = env.BOOTSTRAP_ADMIN_PHONE;
  const adminPassword = env.BOOTSTRAP_ADMIN_PASSWORD;

  if (env.NODE_ENV === 'production' && adminPassword === DEFAULT_EXAMPLE_PASSWORD) {
    console.error('Refusing to seed with the default example password in production.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const db = createDb(pool);

  try {
    for (const row of ACCESS_LEVEL_ROWS) {
      await db
        .insert(accessLevels)
        .values(row)
        .onConflictDoUpdate({
          target: accessLevels.level,
          set: {
            title: row.title,
            description: row.description,
          },
        });
    }
    console.log(`Upserted ${ACCESS_LEVEL_ROWS.length} access_levels rows.`);

    const existingAdmins = await db
      .select({ id: users.id, phone: users.phone })
      .from(users)
      .where(and(eq(users.accessLevel, AccessLevel.ADMINISTRATOR), eq(users.isActive, true)))
      .limit(1);

    if (existingAdmins.length > 0) {
      console.log(
        `Active administrator already exists (${existingAdmins[0]!.id}); skipping bootstrap user creation.`,
      );
      return;
    }

    if (!adminName || !adminPhone || !adminPassword) {
      console.error(
        'BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_PHONE, and BOOTSTRAP_ADMIN_PASSWORD must be set to create the initial administrator.',
      );
      process.exitCode = 1;
      return;
    }

    const adminId = uuidv7();
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
    });

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: adminId,
        accessLevel: AccessLevel.ADMINISTRATOR,
        fullName: adminName,
        phone: adminPhone,
        passwordHash,
        mustChangePassword: true,
        isActive: true,
      });

      await tx.insert(auditEvents).values({
        actorUserId: adminId,
        action: 'user.bootstrap',
        entityType: 'user',
        entityId: adminId,
        metadata: {
          accessLevel: AccessLevel.ADMINISTRATOR,
        },
      });
    });

    console.log(`Created bootstrap administrator ${adminId} (${adminPhone}).`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
