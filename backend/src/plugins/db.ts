import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import type { Env } from '../config/env.js';
import { createDb, type Database } from '../db/client.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
    dbPool: Pool;
  }
}

export interface DbOverride {
  pool: Pool;
  db?: Database;
}

export function registerDb(app: FastifyInstance, config: Env, override?: DbOverride): void {
  const pool =
    override?.pool ??
    new Pool({
      connectionString: config.DATABASE_URL,
    });
  const db = override?.db ?? createDb(pool);

  app.decorate('dbPool', pool);
  app.decorate('db', db);

  if (!override) {
    app.addHook('onReady', async () => {
      await pool.query(
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS username varchar(64) UNIQUE;',
      );
      await pool.query(
        'ALTER TABLE patient_logs ADD COLUMN IF NOT EXISTS location_address varchar(500);',
      );
    });
  }

  app.addHook('onClose', async () => {
    await pool.end();
  });
}
