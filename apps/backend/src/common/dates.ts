import { calendarDateOf, isValidIsoDate, toIsoDate } from '@little-moments/shared';

/** Prisma returns `@db.Date` columns as midnight UTC. */
export function dateToIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` → Date at midnight UTC, suitable for `@db.Date` columns. */
export function isoToDate(iso: string): Date {
  if (!isValidIsoDate(iso)) throw new Error('Invalid ISO date');
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Today's calendar date in an IANA timezone (falls back to UTC for unknown zones). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function addDaysIso(iso: string, days: number): string {
  const d = isoToDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return dateToIso(d);
}

export { calendarDateOf, toIsoDate };
