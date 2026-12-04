import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { notFound } from '../shared/errors.js';
import type {
  CreateDownloadUrlOptions,
  CreateUploadUrlOptions,
  SignedUrlResult,
  StorageAdapter,
  StorageObjectMetadata,
  StorageReadResult,
  StorageWriteResult,
} from './adapter.js';
import { resolveKeyWithinRoot } from './key-validation.js';
import { sign } from './signing.js';

const DEFAULT_UPLOAD_TTL_SECONDS = 15 * 60;
const DEFAULT_DOWNLOAD_TTL_SECONDS = 5 * 60;
const HEALTHCHECK_KEY = 'healthcheck/ping.txt';

export interface LocalStorageOptions {
  rootDir: string;
  signingSecret: string;
  publicApiBase?: string;
}

export class LocalStorageAdapter implements StorageAdapter {
  public readonly driver = 'local';
  public readonly rootDir: string;
  private readonly signingSecret: string;
  private readonly publicApiBase: string;

  constructor(options: LocalStorageOptions) {
    this.rootDir = path.resolve(options.rootDir);
    this.signingSecret = options.signingSecret;
    this.publicApiBase = (options.publicApiBase ?? 'http://localhost:3000').replace(/\/+$/, '');
  }

  async ensureRootDir(): Promise<void> {
    await fs.mkdir(this.rootDir, { recursive: true, mode: 0o700 });
  }

  private resolveSafePath(key: string): string {
    return resolveKeyWithinRoot(this.rootDir, key);
  }

  async ping(): Promise<void> {
    await this.ensureRootDir();
    const stat = await fs.stat(this.rootDir);
    if (!stat.isDirectory()) {
      throw new Error('Storage root is not a directory');
    }

    const probeContent = Buffer.from(`ping-${crypto.randomUUID()}`, 'utf8');
    await this.writeObject(HEALTHCHECK_KEY, probeContent);
    try {
      const readBack = await this.readObject(HEALTHCHECK_KEY);
      const chunks: Buffer[] = [];
      for await (const chunk of readBack.stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
      }
      if (!Buffer.concat(chunks).equals(probeContent)) {
        throw new Error('Storage ping verification failed');
      }
    } finally {
      await this.deleteObject(HEALTHCHECK_KEY);
    }
  }

  async createUploadUrl(key: string, options?: CreateUploadUrlOptions): Promise<SignedUrlResult> {
    const ttl = options?.ttlSeconds ?? DEFAULT_UPLOAD_TTL_SECONDS;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const token = sign(
      {
        key,
        op: 'put',
        exp,
        ...(options?.maxBytes !== undefined ? { maxBytes: options.maxBytes } : {}),
      },
      this.signingSecret,
    );
    return {
      url: `${this.publicApiBase}/api/v1/storage/upload/${token}`,
      expiresAt: new Date(exp * 1000),
    };
  }

  async createDownloadUrl(
    key: string,
    options?: CreateDownloadUrlOptions,
  ): Promise<SignedUrlResult> {
    const ttl = options?.ttlSeconds ?? DEFAULT_DOWNLOAD_TTL_SECONDS;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const token = sign({ key, op: 'get', exp }, this.signingSecret);
    return {
      url: `${this.publicApiBase}/api/v1/storage/download/${token}`,
      expiresAt: new Date(exp * 1000),
    };
  }

  async writeObject(key: string, data: Buffer | Readable): Promise<StorageWriteResult> {
    const targetPath = this.resolveSafePath(key);
    const parentDir = path.dirname(targetPath);
    await fs.mkdir(parentDir, { recursive: true, mode: 0o700 });

    const tempPath = `${targetPath}.${crypto.randomUUID()}.tmp`;
    const hash = crypto.createHash('sha256');
    let sizeBytes = 0;

    const fh = await fs.open(tempPath, 'w', 0o600);
    try {
      if (Buffer.isBuffer(data)) {
        hash.update(data);
        sizeBytes = data.byteLength;
        await fh.writeFile(data);
      } else {
        for await (const chunk of data) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
          hash.update(buf);
          sizeBytes += buf.byteLength;
          await fh.write(buf);
        }
      }

      await fh.sync();
      await fh.close();
      await fs.rename(tempPath, targetPath);

      return {
        sizeBytes,
        sha256: hash.digest('hex'),
      };
    } catch (err) {
      await fh.close().catch(() => undefined);
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
      throw err;
    }
  }

  async readObject(key: string): Promise<StorageReadResult> {
    const targetPath = this.resolveSafePath(key);
    let stat: Awaited<ReturnType<typeof fs.stat>>;
    try {
      stat = await fs.stat(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw notFound('Storage object not found');
      }
      throw err;
    }

    if (!stat.isFile()) {
      throw notFound('Storage object not found');
    }

    return {
      stream: createReadStream(targetPath),
      sizeBytes: stat.size,
    };
  }

  async headObject(key: string): Promise<StorageObjectMetadata | null> {
    const targetPath = this.resolveSafePath(key);
    let stat: Awaited<ReturnType<typeof fs.stat>>;
    try {
      stat = await fs.stat(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw err;
    }

    if (!stat.isFile()) {
      return null;
    }

    const hash = crypto.createHash('sha256');
    const stream = createReadStream(targetPath);
    for await (const chunk of stream) {
      hash.update(chunk as Buffer);
    }

    return {
      sizeBytes: stat.size,
      sha256: hash.digest('hex'),
    };
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await fs.rm(targetPath, { force: true });
  }
}
