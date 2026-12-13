import { randomBytes, scrypt as scryptCb, ScryptOptions, timingSafeEqual } from 'node:crypto';

// scrypt parameters (see docs/SECURITY.md). Stored with each hash so they can be upgraded later:
//   scrypt$<log2N>$<r>$<p>$<salt b64url>$<key b64url>
const LOG_N = 15;
const R = 8;
const P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;

function scrypt(password: string, salt: Buffer, keyLen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize('NFKC'), salt, keyLen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

const maxmem = (n: number, r: number) => 256 * n * r; // 2x the requirement (128*N*r)

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const N = 2 ** LOG_N;
  const key = await scrypt(password, salt, KEY_LEN, { N, r: R, p: P, maxmem: maxmem(N, R) });
  return ['scrypt', LOG_N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/** Constant-time verification. Returns false (never throws) for malformed hashes. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, logN, r, p, saltB64, keyB64] = parts;
  const N = 2 ** Number(logN);
  const expected = Buffer.from(keyB64, 'base64url');
  if (!Number.isInteger(Number(logN)) || Number(logN) > 20 || expected.length === 0) return false;
  try {
    const actual = await scrypt(password, Buffer.from(saltB64, 'base64url'), expected.length, {
      N,
      r: Number(r),
      p: Number(p),
      maxmem: maxmem(N, Number(r)),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** True when a hash was produced with weaker parameters than today's and should be re-hashed. */
export function needsRehash(stored: string): boolean {
  const parts = stored.split('$');
  return parts[0] !== 'scrypt' || Number(parts[1]) < LOG_N || Number(parts[2]) < R;
}

// A real hash of a random password, used to keep login timing constant for unknown accounts.
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}
