import type { Readable } from 'node:stream';

export interface SignedUrlResult {
  url: string;
  expiresAt: Date;
}

export interface StorageObjectMetadata {
  sizeBytes: number;
  sha256?: string;
  contentType?: string;
}

export interface StorageReadResult {
  stream: Readable;
  sizeBytes: number;
  contentType?: string;
}

export interface StorageWriteResult {
  sizeBytes: number;
  sha256: string;
}

export interface CreateUploadUrlOptions {
  ttlSeconds?: number;
  contentType?: string;
  maxBytes?: number;
}

export interface CreateDownloadUrlOptions {
  ttlSeconds?: number;
}

export interface StorageAdapter {
  readonly driver: string;

  /** Verify storage is reachable and writable; throws if unavailable. */
  ping(): Promise<void>;

  createUploadUrl(key: string, options?: CreateUploadUrlOptions): Promise<SignedUrlResult>;

  createDownloadUrl(key: string, options?: CreateDownloadUrlOptions): Promise<SignedUrlResult>;

  writeObject(
    key: string,
    data: Buffer | Readable,
    options?: { contentType?: string },
  ): Promise<StorageWriteResult>;

  readObject(key: string): Promise<StorageReadResult>;

  headObject(key: string): Promise<StorageObjectMetadata | null>;

  deleteObject(key: string): Promise<void>;
}
