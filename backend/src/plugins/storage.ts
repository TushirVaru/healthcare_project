import type { FastifyInstance } from 'fastify';
import type { Env } from '../config/env.js';
import type { StorageAdapter } from '../storage/adapter.js';
import { LocalStorageAdapter } from '../storage/local-storage.js';

declare module 'fastify' {
  interface FastifyInstance {
    storage: StorageAdapter;
  }
}

export async function registerStorage(
  app: FastifyInstance,
  config: Env,
  override?: StorageAdapter,
): Promise<void> {
  if (override) {
    app.decorate('storage', override);
    return;
  }

  const adapter = new LocalStorageAdapter({
    rootDir: config.STORAGE_DIR,
    signingSecret: config.STORAGE_SIGNING_SECRET,
    publicApiBase: config.PUBLIC_API_BASE,
  });

  app.decorate('storage', adapter);

  try {
    await adapter.ping();
  } catch (err) {
    app.log.error(
      { err, storageDir: adapter.rootDir },
      'Local storage initialization or ping failed; readiness check will report degraded',
    );
  }
}
