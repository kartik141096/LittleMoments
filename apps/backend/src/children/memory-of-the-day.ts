import { createHash } from 'node:crypto';
import { formatShortDate, parseIsoDate } from '@little-moments/shared';

export interface MemoryCandidate {
  id: string;
  occurredAt: string; // YYYY-MM-DD
}

export interface MemoryOfTheDayPick {
  id: string;
  label: string;
}

/** Deterministic "random" choice: the same list, seed and day always give the same pick. */
function stablePick<T extends { id: string }>(items: T[], seed: string): T {
  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const n = createHash('sha256').update(seed).digest().readUInt32BE(0);
  return sorted[n % sorted.length];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Memory of the day, from memories dated before `today`:
 *  1. same calendar day in a previous year  → "On this day, 2 years ago"
 *  2. same day of the month in a previous month → "3 months ago today"
 *  3. otherwise any older memory, stable for the whole day → "A moment from 3 Mar 2026"
 */
export function selectMemoryOfTheDay(candidates: MemoryCandidate[], today: string, seed: string): MemoryOfTheDayPick | null {
  const t = parseIsoDate(today);
  if (!t) return null;
  const older = candidates.filter((c) => c.occurredAt < today && parseIsoDate(c.occurredAt));
  if (!older.length) return null;
  const daySeed = `${seed}:${today}`;

  const sameDay = older.filter((c) => {
    const d = parseIsoDate(c.occurredAt)!;
    return d.month === t.month && d.day === t.day && d.year < t.year;
  });
  if (sameDay.length) {
    const pick = stablePick(sameDay, daySeed);
    const years = t.year - parseIsoDate(pick.occurredAt)!.year;
    return { id: pick.id, label: `On this day, ${plural(years, 'year')} ago` };
  }

  const sameDayOfMonth = older.filter((c) => parseIsoDate(c.occurredAt)!.day === t.day);
  if (sameDayOfMonth.length) {
    const pick = stablePick(sameDayOfMonth, daySeed);
    const d = parseIsoDate(pick.occurredAt)!;
    const months = (t.year - d.year) * 12 + (t.month - d.month);
    return { id: pick.id, label: `${plural(months, 'month')} ago today` };
  }

  const pick = stablePick(older, daySeed);
  return { id: pick.id, label: `A moment from ${formatShortDate(pick.occurredAt)}` };
}
