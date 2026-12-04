import { Directory, File, Paths } from 'expo-file-system';

export interface SavedMediaFile {
  localUri: string;
  durationMs: number;
  sizeBytes: number;
}

export type SavedRecordingFile = SavedMediaFile;

function getSubdirectory(...segments: string[]): Directory {
  const dir = new Directory(Paths.document, ...segments);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

async function moveToDocuments(
  tempUri: string,
  durationMs: number,
  prefix: string,
  extension: string,
  ...subpath: string[]
): Promise<SavedMediaFile> {
  const dir = getSubdirectory(...subpath);
  const sourceFile = new File(tempUri);
  const fileName = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`;
  const destinationFile = new File(dir, fileName);

  await sourceFile.move(destinationFile, { overwrite: true });

  const sizeBytes = destinationFile.exists ? destinationFile.size : 0;
  return {
    localUri: destinationFile.uri,
    durationMs: Math.max(0, Math.round(durationMs)),
    sizeBytes,
  };
}

/**
 * Moves a temporary audio recording into `documents/recordings/`.
 * Note: SHA-256 checksum computation is deferred to the sync step.
 */
export async function saveRecordingToDocuments(
  tempUri: string,
  durationMs: number,
): Promise<SavedMediaFile> {
  return moveToDocuments(tempUri, durationMs, 'rec', '.m4a', 'recordings');
}

/**
 * Moves a temporary video recording into `documents/recordings/video/`.
 * Note: SHA-256 checksum computation is deferred to the sync step.
 */
export async function saveVideoToDocuments(
  tempUri: string,
  durationMs: number,
): Promise<SavedMediaFile> {
  return moveToDocuments(tempUri, durationMs, 'vid', '.mp4', 'recordings', 'video');
}

export function deleteRecording(localUri: string | undefined | null): void {
  if (!localUri) {
    return;
  }
  try {
    const file = new File(localUri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors for already-removed temporary files
  }
}
