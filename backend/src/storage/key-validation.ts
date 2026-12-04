import path from 'node:path';
import { validation } from '../shared/errors.js';

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

/**
 * Validates an object storage key so it cannot escape the storage root.
 * Accepts only relative keys made of safe segments (letters, digits, '-', '_', '.', '/').
 * Rejects absolute paths, '..', '.', backslashes, empty segments, and NUL bytes.
 */
export function validateStorageKey(key: string): string {
  if (!key || typeof key !== 'string') {
    throw validation('Storage key must be a non-empty string');
  }

  if (key.includes('\0')) {
    throw validation('Storage key must not contain NUL bytes');
  }

  if (key.includes('\\')) {
    throw validation('Storage key must not contain backslashes');
  }

  if (key.startsWith('/') || path.posix.isAbsolute(key) || /^[a-zA-Z]:/.test(key)) {
    throw validation('Storage key must be a relative path');
  }

  const segments = key.split('/');
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..' || !SAFE_SEGMENT_RE.test(segment)) {
      throw validation('Storage key contains invalid path segments');
    }
  }

  return key;
}

/**
 * Resolves a validated relative key inside rootDir and verifies it stays within rootDir.
 */
export function resolveKeyWithinRoot(rootDir: string, key: string): string {
  const safeKey = validateStorageKey(key);
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, ...safeKey.split('/'));
  const rootWithSep = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;

  if (!resolvedTarget.startsWith(rootWithSep)) {
    throw validation('Storage key escapes root directory');
  }

  return resolvedTarget;
}
