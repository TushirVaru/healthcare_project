import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const FFMPEG_CANDIDATES = [
  process.env.FFMPEG_PATH,
  'ffmpeg',
  ...(process.platform === 'win32' ? ['C:\\ffmpeg\\bin\\ffmpeg.exe'] : []),
].filter((v): v is string => Boolean(v && v.trim()));

const FFPROBE_CANDIDATES = [
  process.env.FFPROBE_PATH,
  'ffprobe',
  ...(process.platform === 'win32' ? ['C:\\ffmpeg\\bin\\ffprobe.exe'] : []),
].filter((v): v is string => Boolean(v && v.trim()));

let resolvedFfmpeg: string | null | undefined;
let resolvedFfprobe: string | null | undefined;

async function findExecutable(candidates: string[]): Promise<string | null> {
  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ['-version'], { timeout: 3000 });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function getFfmpeg(): Promise<string | null> {
  if (resolvedFfmpeg === undefined) {
    resolvedFfmpeg = await findExecutable(FFMPEG_CANDIDATES);
  }
  return resolvedFfmpeg;
}

async function getFfprobe(): Promise<string | null> {
  if (resolvedFfprobe === undefined) {
    resolvedFfprobe = await findExecutable(FFPROBE_CANDIDATES);
  }
  return resolvedFfprobe;
}

export interface MediaProbeInfo {
  formatName: string;
  videoCodec: string | null;
  audioCodec: string | null;
}

export async function probeMediaFile(filePath: string): Promise<MediaProbeInfo | null> {
  const ffprobe = await getFfprobe();
  if (!ffprobe) return null;

  try {
    const { stdout } = await execFileAsync(
      ffprobe,
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_name,codec_type',
        '-show_entries',
        'format=format_name',
        '-of',
        'json',
        filePath,
      ],
      { timeout: 10000 },
    );

    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string; codec_name?: string }>;
      format?: { format_name?: string };
    };

    const streams = parsed.streams ?? [];
    const video = streams.find((s) => s.codec_type === 'video');
    const audio = streams.find((s) => s.codec_type === 'audio');

    return {
      formatName: parsed.format?.format_name ?? '',
      videoCodec: video?.codec_name ?? null,
      audioCodec: audio?.codec_name ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Normalizes an uploaded local media file in-place for universal web + mobile playback:
 * - Video (.mp4): H.264 (yuv420p) + AAC + faststart (transcodes HEVC/VP9/etc. to H.264).
 * - Voice (.m4a): AAC + faststart (remuxes AAC or transcodes WebM/Opus to AAC).
 * Returns true if the file was rewritten, false if skipped or ffmpeg unavailable.
 */
export async function normalizeMediaFileInPlace(
  filePath: string,
  kind: 'voice' | 'video',
): Promise<boolean> {
  const ffmpeg = await getFfmpeg();
  if (!ffmpeg) return false;

  const probe = await probeMediaFile(filePath);
  const ext = path.extname(filePath) || (kind === 'video' ? '.mp4' : '.m4a');
  const tmpPath = `${filePath}.norm${ext}`;

  try {
    const args: string[] = ['-y', '-i', filePath];

    if (kind === 'video') {
      const isAlreadyH264 = probe?.videoCodec === 'h264';
      const isAacOrNoAudio = !probe?.audioCodec || probe.audioCodec === 'aac';
      if (isAlreadyH264 && isAacOrNoAudio) {
        args.push('-c', 'copy', '-movflags', '+faststart');
      } else {
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '24',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-movflags',
          '+faststart',
        );
      }
    } else {
      const isMp4Container = probe?.formatName.includes('mp4') ?? false;
      const isAac = probe?.audioCodec === 'aac';
      if (isMp4Container && isAac) {
        args.push('-c', 'copy', '-movflags', '+faststart');
      } else {
        args.push('-vn', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart');
      }
    }

    args.push(tmpPath);
    await execFileAsync(ffmpeg, args, { timeout: 60000 });

    const stat = await fs.stat(tmpPath);
    if (stat.size > 0) {
      await fs.rename(tmpPath, filePath);
      return true;
    }
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    return false;
  } catch {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    return false;
  }
}
