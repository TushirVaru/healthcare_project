import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

export interface PendingRecordingUpload {
  logId: string;
  kind: 'voice' | 'video';
  localUri: string;
  durationMs: number;
  sizeBytes: number;
  mimeType: string;
  lastError?: string;
}

const INDEX_FILE_NAME = 'pending-uploads.json';
const memoryMap = new Map<string, PendingRecordingUpload>();
let hydrated = false;

function makeKey(logId: string, kind: 'voice' | 'video'): string {
  return `${logId}:${kind}`;
}

function getIndexFile(): File | null {
  if (Platform.OS === 'web') {
    return null;
  }
  return new File(Paths.document, INDEX_FILE_NAME);
}

async function hydrate(): Promise<void> {
  if (hydrated) return;
  hydrated = true;

  if (Platform.OS === 'web') {
    try {
      const raw = globalThis.localStorage?.getItem(INDEX_FILE_NAME);
      if (raw) {
        const list = JSON.parse(raw) as PendingRecordingUpload[];
        for (const item of list) {
          memoryMap.set(makeKey(item.logId, item.kind), item);
        }
      }
    } catch {
      // Ignore parse errors
    }
    return;
  }

  try {
    const file = getIndexFile();
    if (file && file.exists) {
      const raw = await file.text();
      const list = JSON.parse(raw) as PendingRecordingUpload[];
      for (const item of list) {
        memoryMap.set(makeKey(item.logId, item.kind), item);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

async function persist(): Promise<void> {
  const payload = JSON.stringify(Array.from(memoryMap.values()));

  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(INDEX_FILE_NAME, payload);
    } catch {
      // Ignore web storage failure
    }
    return;
  }

  try {
    const file = getIndexFile();
    if (!file) return;
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    file.write(payload);
  } catch {
    // Ignore persistence error; memory copy remains active
  }
}

export async function savePendingUpload(item: PendingRecordingUpload): Promise<void> {
  await hydrate();
  memoryMap.set(makeKey(item.logId, item.kind), item);
  await persist();
}

export async function clearPendingUpload(logId: string, kind: 'voice' | 'video'): Promise<void> {
  await hydrate();
  memoryMap.delete(makeKey(logId, kind));
  await persist();
}

export async function getPendingUploadsForLog(logId: string): Promise<PendingRecordingUpload[]> {
  await hydrate();
  const matches: PendingRecordingUpload[] = [];
  for (const item of memoryMap.values()) {
    if (item.logId === logId) {
      matches.push(item);
    }
  }
  return matches;
}
