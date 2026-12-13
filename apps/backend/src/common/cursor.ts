import { isValidIsoDate } from '@little-moments/shared';
import { Errors } from './api-error';

/** Keyset position for lists ordered by (occurredAt desc, id desc). */
export interface DateIdCursor {
  occurredAt: string; // YYYY-MM-DD
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(value: object): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

/** Returns the decoded object or throws a 400 that does not reveal internals. */
export function decodeCursor<T>(cursor: string, guard: (v: unknown) => v is T): T {
  try {
    if (!/^[A-Za-z0-9_-]{1,512}$/.test(cursor)) throw new Error('bad');
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!guard(parsed)) throw new Error('bad');
    return parsed;
  } catch {
    throw Errors.validation('cursor', "That page link has expired. Please refresh and try again.");
  }
}

export const isDateIdCursor = (v: unknown): v is DateIdCursor =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as DateIdCursor).occurredAt === 'string' &&
  isValidIsoDate((v as DateIdCursor).occurredAt) &&
  typeof (v as DateIdCursor).id === 'string' &&
  UUID.test((v as DateIdCursor).id);

export function encodeDateIdCursor(c: DateIdCursor): string {
  return encodeCursor({ occurredAt: c.occurredAt, id: c.id });
}

export function decodeDateIdCursor(cursor: string): DateIdCursor {
  return decodeCursor(cursor, isDateIdCursor);
}

export function clampLimit(limit: number | undefined, def: number, max: number): number {
  if (!limit || !Number.isFinite(limit)) return def;
  return Math.min(Math.max(1, Math.floor(limit)), max);
}

export { UUID as UUID_REGEX };
