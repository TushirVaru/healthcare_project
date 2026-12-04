import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { env } from '../config/env.js';
import { createDb } from '../db/client.js';

async function main(): Promise<void> {
  if (!env.DATABASE_URL_TEST) {
    console.error('DATABASE_URL_TEST is required to run test database migrations.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: env.DATABASE_URL_TEST });
  const db = createDb(pool);

  try {
    await migrate(db, { migrationsFolder: './src/db/migrations' });
    console.log('Test database migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('Test database migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
