// Magic-byte detection for the formats we accept. Client-provided MIME types are never trusted:
// after upload, the first bytes of the object must match the declared type.

export type DetectedType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'
  | 'image/heif'
  | 'video/mp4'
  | 'video/quicktime'
  | 'audio/mp4'
  | 'audio/aac'
  | 'audio/mpeg'
  | 'audio/wav'
  | 'audio/webm';

/** Bytes needed by detectFileType. */
export const SIGNATURE_BYTES = 64;

const ascii = (buf: Buffer, start: number, end: number) => buf.subarray(start, end).toString('latin1');

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs']);
const HEIF_BRANDS = new Set(['mif1', 'msf1', 'mif2']);
const AUDIO_MP4_BRANDS = new Set(['M4A ', 'M4B ', 'M4P ', 'F4A ', 'F4B ']);
const VIDEO_MP4_BRANDS = new Set([
  'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'iso8', 'mp41', 'mp42', 'mp71', 'avc1', 'dash', 'M4V ', 'M4VH', 'M4VP',
  'MSNV', 'NDAS', 'f4v ', 'mmp4', '3gp4', '3gp5', '3gp6', '3g2a',
]);
const QT_ATOMS = new Set(['moov', 'mdat', 'wide', 'free', 'skip', 'pnot']);

/** Reads an EBML variable-length integer at `pos`. IDs keep their length-marker bit; sizes drop it. */
function readVint(buf: Buffer, pos: number, keepMarker: boolean): { value: number; length: number } | null {
  if (pos >= buf.length) return null;
  const first = buf[pos];
  if (first === 0) return null;
  const length = Math.clz32(first) - 23; // 1..8
  if (pos + length > buf.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  for (let i = 1; i < length; i++) value = value * 256 + buf[pos + i];
  return { value, length };
}

const EBML_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
const EBML_DOCTYPE_ID = 0x4282;

/**
 * WebM = EBML header (1A 45 DF A3) whose DocType element is exactly "webm". Other EBML documents —
 * including generic Matroska (`matroska`) — are not accepted.
 */
function isWebm(buf: Buffer): boolean {
  if (buf.length < 8 || !buf.subarray(0, 4).equals(EBML_MAGIC)) return false;
  const headerSize = readVint(buf, 4, false);
  if (!headerSize) return false;
  let pos = 4 + headerSize.length;
  const end = Math.min(buf.length, pos + headerSize.value);
  while (pos < end) {
    const id = readVint(buf, pos, true);
    if (!id || id.length > 4) return false;
    const size = readVint(buf, pos + id.length, false);
    if (!size) return false;
    const dataStart = pos + id.length + size.length;
    if (id.value === EBML_DOCTYPE_ID) {
      if (size.value > 16 || dataStart + size.value > buf.length) return false;
      // DocType is an ASCII string, possibly NUL-padded.
      return ascii(buf, dataStart, dataStart + size.value).replace(/\0+$/, '') === 'webm';
    }
    pos = dataStart + size.value;
  }
  return false;
}

/** Detects the real file type from leading bytes, or null if it is not an accepted format. */
export function detectFileType(buf: Buffer): DetectedType | null {
  if (buf.length < 4) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }

  // RIFF containers: WEBP / WAVE
  if (buf.length >= 12 && ascii(buf, 0, 4) === 'RIFF') {
    const form = ascii(buf, 8, 12);
    if (form === 'WEBP') return 'image/webp';
    if (form === 'WAVE') return 'audio/wav';
    return null;
  }

  // ISO base media (MP4, MOV, M4A, HEIC): [size:4]['ftyp'][major brand:4][minor:4][compatible brands…]
  if (buf.length >= 12 && ascii(buf, 4, 8) === 'ftyp') {
    const boxSize = buf.readUInt32BE(0);
    const end = Math.min(buf.length, boxSize >= 16 ? boxSize : buf.length);
    const brands = [ascii(buf, 8, 12)];
    for (let i = 16; i + 4 <= end; i += 4) brands.push(ascii(buf, i, i + 4));
    const major = brands[0];

    if (HEIC_BRANDS.has(major)) return 'image/heic';
    if (HEIF_BRANDS.has(major)) return brands.some((b) => HEIC_BRANDS.has(b)) ? 'image/heic' : 'image/heif';
    if (major === 'qt  ') return 'video/quicktime';
    if (AUDIO_MP4_BRANDS.has(major)) return 'audio/mp4';
    if (VIDEO_MP4_BRANDS.has(major)) return 'video/mp4';
    // Unknown major brand: fall back to compatible brands.
    if (brands.some((b) => HEIC_BRANDS.has(b))) return 'image/heic';
    if (brands.some((b) => AUDIO_MP4_BRANDS.has(b))) return 'audio/mp4';
    if (brands.includes('qt  ')) return 'video/quicktime';
    if (brands.some((b) => VIDEO_MP4_BRANDS.has(b))) return 'video/mp4';
    return null;
  }

  // Older QuickTime files may start with another top-level atom.
  if (buf.length >= 8 && QT_ATOMS.has(ascii(buf, 4, 8))) return 'video/quicktime';

  // WebM (EBML with DocType "webm"), e.g. browser MediaRecorder output
  if (isWebm(buf)) return 'audio/webm';

  // MP3 with ID3v2 tag
  if (ascii(buf, 0, 3) === 'ID3') return 'audio/mpeg';

  // Frame sync (11 bits set): distinguish ADTS AAC (layer bits 00) from MPEG audio (layer ≠ 00).
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    const layer = (buf[1] >> 1) & 0x03;
    const versionBits = (buf[1] >> 3) & 0x03;
    if ((buf[1] & 0xf6) === 0xf0) return 'audio/aac'; // 1111 x00x: ADTS (MPEG-4/2 AAC)
    if (layer !== 0 && versionBits !== 1) return 'audio/mpeg';
  }

  return null;
}

/** Which detected types satisfy each declared (allow-listed) MIME type. */
const COMPATIBLE: Record<string, readonly DetectedType[]> = {
  'image/jpeg': ['image/jpeg'],
  'image/png': ['image/png'],
  'image/webp': ['image/webp'],
  'image/heic': ['image/heic', 'image/heif'],
  'image/heif': ['image/heic', 'image/heif'],
  'video/mp4': ['video/mp4', 'video/quicktime'],
  'video/quicktime': ['video/quicktime', 'video/mp4'],
  // Many recorders write M4A with a generic ISO brand (isom/mp42).
  'audio/mp4': ['audio/mp4', 'video/mp4'],
  'audio/x-m4a': ['audio/mp4', 'video/mp4'],
  'audio/m4a': ['audio/mp4', 'video/mp4'],
  'audio/aac': ['audio/aac', 'audio/mp4'],
  'audio/mpeg': ['audio/mpeg'],
  'audio/wav': ['audio/wav'],
  'audio/x-wav': ['audio/wav'],
  'audio/webm': ['audio/webm'],
};

export function signatureMatches(declaredMime: string, buf: Buffer): boolean {
  const detected = detectFileType(buf);
  return !!detected && (COMPATIBLE[declaredMime] ?? []).includes(detected);
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
};

export function extensionFor(mime: string): string {
  return EXTENSIONS[mime] ?? 'bin';
}
