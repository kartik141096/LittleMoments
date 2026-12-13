import sharp from 'sharp';
import { detectFileType, signatureMatches } from './file-type';

const ftyp = (major: string, ...compatible: string[]) => {
  const brands = [major, '\0\0\0\0', ...compatible];
  const size = 8 + brands.length * 4;
  const b = Buffer.alloc(size + 16);
  b.writeUInt32BE(size, 0);
  b.write('ftyp', 4, 'latin1');
  brands.forEach((brand, i) => b.write(brand, 8 + i * 4, 'latin1'));
  return b;
};
const riff = (form: string) => Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from(form), Buffer.alloc(20)]);
/** EBML header as written by browser MediaRecorder (Chrome/Firefox), with the given DocType. */
const ebml = (docType: string) => {
  const el = (id: number[], data: Buffer) => Buffer.concat([Buffer.from(id), Buffer.from([0x80 | data.length]), data]);
  const body = Buffer.concat([
    el([0x42, 0x86], Buffer.from([1])), // EBMLVersion
    el([0x42, 0xf7], Buffer.from([1])), // EBMLReadVersion
    el([0x42, 0xf2], Buffer.from([4])), // EBMLMaxIDLength
    el([0x42, 0xf3], Buffer.from([8])), // EBMLMaxSizeLength
    el([0x42, 0x82], Buffer.from(docType, 'latin1')), // DocType
    el([0x42, 0x87], Buffer.from([4])), // DocTypeVersion
    el([0x42, 0x85], Buffer.from([2])), // DocTypeReadVersion
  ]);
  // Followed by the start of a Segment element (18 53 80 67, unknown size).
  return Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80 | body.length]), body, Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff])]);
};
const image = (format: 'jpeg' | 'png' | 'webp') =>
  sharp({ create: { width: 4, height: 4, channels: 3, background: '#f4c7a1' } }).toFormat(format).toBuffer();

describe('detectFileType', () => {
  it('detects real images produced by an encoder', async () => {
    expect(detectFileType(await image('jpeg'))).toBe('image/jpeg');
    expect(detectFileType(await image('png'))).toBe('image/png');
    expect(detectFileType(await image('webp'))).toBe('image/webp');
  });

  it('detects ISO-BMFF family by brand', () => {
    expect(detectFileType(ftyp('heic', 'mif1', 'heic'))).toBe('image/heic');
    expect(detectFileType(ftyp('mif1', 'heic'))).toBe('image/heic');
    expect(detectFileType(ftyp('mif1', 'miaf'))).toBe('image/heif');
    expect(detectFileType(ftyp('isom', 'iso2', 'avc1', 'mp41'))).toBe('video/mp4');
    expect(detectFileType(ftyp('mp42', 'isom'))).toBe('video/mp4');
    expect(detectFileType(ftyp('qt  ', 'qt  '))).toBe('video/quicktime');
    expect(detectFileType(ftyp('M4A ', 'M4A ', 'mp42', 'isom'))).toBe('audio/mp4');
  });

  it('detects legacy QuickTime atoms, audio formats and WAV', () => {
    const mov = Buffer.concat([Buffer.from([0, 0, 0, 8]), Buffer.from('wide'), Buffer.alloc(8)]);
    expect(detectFileType(mov)).toBe('video/quicktime');
    expect(detectFileType(Buffer.from([0xff, 0xf1, 0x50, 0x80, 0x00, 0x1f, 0xfc]))).toBe('audio/aac');
    expect(detectFileType(Buffer.from([0xff, 0xf9, 0x50, 0x80, 0x00, 0x1f, 0xfc]))).toBe('audio/aac');
    expect(detectFileType(Buffer.from([0xff, 0xfb, 0x90, 0x64, 0x00]))).toBe('audio/mpeg');
    expect(detectFileType(Buffer.from([0xff, 0xf3, 0x90, 0x64, 0x00]))).toBe('audio/mpeg');
    expect(detectFileType(Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00', 'latin1'))).toBe('audio/mpeg');
    expect(detectFileType(riff('WAVE'))).toBe('audio/wav');
  });

  it('detects WebM by EBML magic + DocType "webm" only', () => {
    expect(detectFileType(ebml('webm'))).toBe('audio/webm');
    // 8-byte size vint (as some muxers write) is parsed too.
    const long = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0, 0, 0, 0, 0, 0, 0x0b]), Buffer.from([0x42, 0x82, 0x84]), Buffer.from('webm'), Buffer.alloc(8)]);
    expect(detectFileType(long)).toBe('audio/webm');
    expect(detectFileType(ebml('matroska'))).toBeNull();
    expect(detectFileType(ebml('webmx'))).toBeNull();
    expect(detectFileType(ebml('mkv'))).toBeNull();
    // Magic without a DocType element, truncated header, or near-miss magic.
    expect(detectFileType(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x86, 0x81, 0x01, 0, 0, 0]))).toBeNull();
    expect(detectFileType(ebml('webm').subarray(0, 20))).toBeNull();
    expect(detectFileType(Buffer.from([0x1a, 0x45, 0xdf, 0xa2, 0x80, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]))).toBeNull();
    // "webm" appearing elsewhere does not count.
    expect(detectFileType(Buffer.from('webm webm webm webm'))).toBeNull();
  });

  it('rejects everything else', () => {
    expect(detectFileType(Buffer.from('this is definitely not a picture'))).toBeNull();
    expect(detectFileType(Buffer.from('%PDF-1.7\n%âãÏÓ', 'latin1'))).toBeNull();
    expect(detectFileType(Buffer.from('PK\x03\x04\x14\x00', 'latin1'))).toBeNull();
    expect(detectFileType(Buffer.from('MZ\x90\x00\x03\x00', 'latin1'))).toBeNull();
    expect(detectFileType(Buffer.from('GIF89a\x01\x00', 'latin1'))).toBeNull();
    expect(detectFileType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectFileType(riff('AVI '))).toBeNull();
    expect(detectFileType(ftyp('crx '))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
    expect(detectFileType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});

describe('signatureMatches', () => {
  it('accepts compatible declared types', async () => {
    expect(signatureMatches('image/jpeg', await image('jpeg'))).toBe(true);
    expect(signatureMatches('image/heif', ftyp('heic'))).toBe(true);
    expect(signatureMatches('video/quicktime', ftyp('isom'))).toBe(true);
    expect(signatureMatches('audio/x-m4a', ftyp('M4A '))).toBe(true);
    expect(signatureMatches('audio/m4a', ftyp('mp42', 'isom'))).toBe(true);
    expect(signatureMatches('audio/x-wav', riff('WAVE'))).toBe(true);
    expect(signatureMatches('audio/webm', ebml('webm'))).toBe(true);
  });

  it('rejects mismatches between declared type and content', async () => {
    expect(signatureMatches('image/jpeg', Buffer.from('hello, I am text'))).toBe(false);
    expect(signatureMatches('image/jpeg', await image('png'))).toBe(false);
    expect(signatureMatches('image/png', ftyp('isom'))).toBe(false);
    expect(signatureMatches('video/mp4', ftyp('M4A '))).toBe(false);
    expect(signatureMatches('audio/mpeg', riff('WAVE'))).toBe(false);
    expect(signatureMatches('application/pdf', Buffer.from('%PDF-1.7'))).toBe(false);
    expect(signatureMatches('audio/webm', ebml('matroska'))).toBe(false);
    expect(signatureMatches('audio/webm', ftyp('M4A '))).toBe(false);
    expect(signatureMatches('audio/mp4', ebml('webm'))).toBe(false);
    expect(signatureMatches('video/mp4', ebml('webm'))).toBe(false);
  });
});
