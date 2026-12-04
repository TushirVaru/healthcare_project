import fs from 'node:fs/promises';
import { env } from '../config/env.js';
import { LocalStorageAdapter } from '../storage/local-storage.js';

async function main(): Promise<void> {
  const adapter = new LocalStorageAdapter({
    rootDir: env.STORAGE_DIR,
    signingSecret: env.STORAGE_SIGNING_SECRET,
    publicApiBase: env.PUBLIC_API_BASE,
  });

  try {
    await adapter.ping();
    const stat = await fs.stat(adapter.rootDir);
    const modeOctal = (stat.mode & 0o777).toString(8).padStart(4, '0');
    console.log(`Storage initialized and writable: ${adapter.rootDir} (mode ${modeOctal})`);
  } catch (err) {
    console.error(
      `Failed to initialize storage at ${adapter.rootDir}:`,
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }
}

void main();
