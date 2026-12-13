import { execFile } from 'node:child_process';
import sharp from 'sharp';

export const THUMBNAIL_SIZE = 480;

export interface Thumbnail {
  buffer: Buffer;
  width: number;
  height: number;
}

/** 480px WebP thumbnail, rotated by EXIF orientation, with all metadata stripped (sharp's default). */
export async function makeThumbnail(input: Buffer): Promise<Thumbnail> {
  const meta = await sharp(input, { failOn: 'error' }).metadata();
  const swap = (meta.orientation ?? 1) >= 5; // EXIF 5–8 are rotated by 90°
  const width = (swap ? meta.height : meta.width) ?? 0;
  const height = (swap ? meta.width : meta.height) ?? 0;
  const buffer = await sharp(input, { failOn: 'error' })
    .rotate()
    .resize({ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  return { buffer, width, height };
}

/** Best-effort dimensions when a thumbnail cannot be produced (e.g. HEIC without HEVC support). */
export async function readDimensions(input: Buffer): Promise<{ width: number; height: number } | null> {
  try {
    const meta = await sharp(input).metadata();
    if (!meta.width || !meta.height) return null;
    const swap = (meta.orientation ?? 1) >= 5;
    return { width: swap ? meta.height : meta.width, height: swap ? meta.width : meta.height };
  } catch {
    return null;
  }
}

function run(cmd: string, args: string[], timeoutMs: number, binary = false): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024, encoding: binary ? 'buffer' : 'buffer' },
      (err, stdout) => (err ? reject(err) : resolve(stdout as Buffer)),
    );
  });
}

let ffprobeAvailable: Promise<boolean> | undefined;
let ffmpegAvailable: Promise<boolean> | undefined;

export function hasFfprobe(): Promise<boolean> {
  ffprobeAvailable ??= run('ffprobe', ['-version'], 5_000).then(() => true, () => false);
  return ffprobeAvailable;
}

export function hasFfmpeg(): Promise<boolean> {
  ffmpegAvailable ??= run('ffmpeg', ['-version'], 5_000).then(() => true, () => false);
  return ffmpegAvailable;
}

export interface ProbeResult {
  durationMs: number | null;
  width: number | null;
  height: number | null;
}

/** Reads duration (and video dimensions) via ffprobe. `source` is a short-lived internal URL. */
export async function probe(source: string): Promise<ProbeResult> {
  const out = await run(
    'ffprobe',
    ['-v', 'error', '-print_format', 'json', '-show_entries', 'format=duration:stream=codec_type,width,height', source],
    60_000,
  );
  const json = JSON.parse(out.toString('utf8')) as {
    format?: { duration?: string };
    streams?: { codec_type?: string; width?: number; height?: number }[];
  };
  const duration = Number(json.format?.duration);
  const video = json.streams?.find((s) => s.codec_type === 'video' && s.width && s.height);
  return {
    durationMs: Number.isFinite(duration) ? Math.round(duration * 1000) : null,
    width: video?.width ?? null,
    height: video?.height ?? null,
  };
}

/** A single poster frame (PNG) from a video, about one second in (or the first frame for short clips). */
export async function posterFrame(source: string, durationMs: number | null): Promise<Buffer> {
  const at = durationMs && durationMs > 2000 ? '1' : '0';
  return run(
    'ffmpeg',
    ['-v', 'error', '-ss', at, '-i', source, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1'],
    60_000,
    true,
  );
}
