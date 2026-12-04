import crypto from 'node:crypto';
import { z } from 'zod';
import { forbidden } from '../shared/errors.js';
import { validateStorageKey } from './key-validation.js';

export type StorageTokenOp = 'put' | 'get';

export interface StorageTokenPayload {
  key: string;
  op: StorageTokenOp;
  exp: number;
  maxBytes?: number;
}

const payloadSchema = z.object({
  key: z.string().min(1),
  op: z.enum(['put', 'get']),
  exp: z.number().int().positive(),
  maxBytes: z.number().int().positive().optional(),
});

const TOKEN_ERROR_MESSAGE = 'Invalid or expired storage token';

function computeSignature(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function sign(payload: StorageTokenPayload, secret: string): string {
  validateStorageKey(payload.key);
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = computeSignature(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verify(
  token: string,
  secret: string,
  expectedOp?: StorageTokenOp,
): StorageTokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = computeSignature(encodedPayload, secret);

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  const parsed = payloadSchema.safeParse(parsedRaw);
  if (!parsed.success) {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  try {
    validateStorageKey(parsed.data.key);
  } catch {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  if (expectedOp && parsed.data.op !== expectedOp) {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (parsed.data.exp <= nowSeconds) {
    throw forbidden(TOKEN_ERROR_MESSAGE);
  }

  return parsed.data;
}

export const signStorageToken = sign;
export const verifyStorageToken = verify;
