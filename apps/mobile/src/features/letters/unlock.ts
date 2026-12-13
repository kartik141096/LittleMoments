import {
  birthdayAtAge,
  calculateAge,
  formatLongDate,
  todayIsoDate,
  type LetterUnlockDto,
  type LetterUnlockInput,
} from '@little-moments/shared';

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** The child's current age in whole years (0 for babies). */
export function currentAgeYears(dateOfBirth: string, today = todayIsoDate()): number {
  return calculateAge(dateOfBirth, today)?.years ?? 0;
}

/** Resolved opening date for a draft unlock, or null when open / incomplete. */
export function opensOnFor(unlock: LetterUnlockInput, dateOfBirth: string): string | null {
  if (unlock.type === 'DATE') return unlock.date;
  if (unlock.type === 'AGE') return birthdayAtAge(dateOfBirth, unlock.age);
  return null;
}

/** Client-side check mirroring the server rules (the server is the source of truth). */
export function unlockProblem(unlock: LetterUnlockInput, dateOfBirth: string, today = todayIsoDate()): string | null {
  if (unlock.type === 'DATE') {
    if (!unlock.date) return 'Choose the day this letter should open.';
    if (unlock.date <= today) return 'Choose a day after today.';
  }
  if (unlock.type === 'AGE') {
    if (unlock.age <= currentAgeYears(dateOfBirth, today)) return 'Choose an age they haven’t reached yet.';
  }
  return null;
}

/** "Opens on Monday, 1 April 2044 — when Mila turns 18" */
export function opensLabel(unlock: Pick<LetterUnlockDto, 'type' | 'age' | 'opensOn'>, childName: string): string | null {
  if (!unlock.opensOn) return null;
  const when = formatLongDate(unlock.opensOn);
  return unlock.type === 'AGE' && unlock.age != null ? `${when} — when ${childName} turns ${unlock.age}` : when;
}

/** Short "in 17 years" / "in 3 months" / "tomorrow" for a future date. */
export function timeUntil(opensOn: string, today = todayIsoDate()): string | null {
  const a = calculateAge(today, opensOn);
  if (!a || a.totalDays <= 0) return null;
  if (a.totalDays === 1) return 'tomorrow';
  if (a.years >= 1) return `in ${a.years} ${a.years === 1 ? 'year' : 'years'}`;
  if (a.months >= 1) return `in ${a.months} ${a.months === 1 ? 'month' : 'months'}`;
  return `in ${a.totalDays} days`;
}
