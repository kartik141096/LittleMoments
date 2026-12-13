// Pure date helpers. Calendar dates are `YYYY-MM-DD` strings interpreted as local calendar
// days (no timezone), which is how memories are dated.

export interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIsoDate(value: string): CalendarDate | null {
  const m = ISO_DATE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toIsoDate(d: CalendarDate): string {
  return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

/** Local calendar date of a JS Date. */
export function calendarDateOf(date: Date): CalendarDate {
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

export function todayIsoDate(now: Date = new Date()): string {
  return toIsoDate(calendarDateOf(now));
}

function compare(a: CalendarDate, b: CalendarDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

function dayNumber(d: CalendarDate): number {
  return Math.round(Date.UTC(d.year, d.month - 1, d.day) / 86_400_000);
}

function addMonthsClamped(d: CalendarDate, months: number): CalendarDate {
  const index = d.year * 12 + (d.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month, day: Math.min(d.day, daysInMonth(year, month)) };
}

export interface ChildAge {
  years: number;
  months: number;
  days: number;
  totalDays: number;
}

/**
 * Age between a date of birth and `on`, in whole years, months and days.
 * Returns null if `on` is before the date of birth.
 */
export function calculateAge(dateOfBirth: string, on: CalendarDate | string): ChildAge | null {
  const dob = parseIsoDate(dateOfBirth);
  const at = typeof on === 'string' ? parseIsoDate(on) : on;
  if (!dob || !at || compare(at, dob) < 0) return null;

  // Whole months elapsed, using a month-end-clamped anniversary (31 Jan + 1 month = 28/29 Feb).
  let totalMonths = (at.year - dob.year) * 12 + (at.month - dob.month);
  let anchor = addMonthsClamped(dob, totalMonths);
  if (compare(anchor, at) > 0) {
    totalMonths -= 1;
    anchor = addMonthsClamped(dob, totalMonths);
  }

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: dayNumber(at) - dayNumber(anchor),
    totalDays: dayNumber(at) - dayNumber(dob),
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Human, warm age label: "2 weeks old", "8 months old", "1 year and 3 months old", "4 years old".
 * Returns "arriving soon" for future dates of birth.
 */
export function formatAge(dateOfBirth: string, on: CalendarDate | string = calendarDateOf(new Date())): string {
  const age = calculateAge(dateOfBirth, on);
  if (!age) return 'arriving soon';
  if (age.totalDays === 0) return 'born today';
  if (age.years === 0 && age.months === 0) {
    if (age.totalDays < 14) return `${plural(age.totalDays, 'day')} old`;
    return `${plural(Math.floor(age.totalDays / 7), 'week')} old`;
  }
  if (age.years === 0) return `${plural(age.months, 'month')} old`;
  if (age.years < 3 && age.months > 0) return `${plural(age.years, 'year')} and ${plural(age.months, 'month')} old`;
  return `${plural(age.years, 'year')} old`;
}

/** True when today is exactly a whole-month birthday (e.g. "8 months old today"). */
export function isMonthiversary(dateOfBirth: string, on: CalendarDate | string): boolean {
  const age = calculateAge(dateOfBirth, on);
  return !!age && age.totalDays > 0 && age.days === 0;
}

export function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "December 2026" from "2026-12" or "2026-12-03" */
export function formatMonthLabel(isoMonthOrDate: string): string {
  const [y, m] = isoMonthOrDate.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** "Tuesday, 3 December 2026"; "Today"/"Yesterday" when `relative` is true. */
export function formatLongDate(isoDate: string, opts: { relative?: boolean; now?: Date } = {}): string {
  const d = parseIsoDate(isoDate);
  if (!d) return isoDate;
  if (opts.relative) {
    const today = calendarDateOf(opts.now ?? new Date());
    const diff = calculateAge(isoDate, today)?.totalDays;
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
  }
  const weekday = WEEKDAYS[new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()];
  return `${weekday}, ${d.day} ${MONTHS[d.month - 1]} ${d.year}`;
}

/** "3 Dec 2026" */
export function formatShortDate(isoDate: string): string {
  const d = parseIsoDate(isoDate);
  if (!d) return isoDate;
  return `${d.day} ${MONTHS[d.month - 1].slice(0, 3)} ${d.year}`;
}

/**
 * The date a child turns `age` (their birthday that year). A 29 February birthday falls on
 * 28 February in non-leap years.
 */
export function birthdayAtAge(dateOfBirth: string, age: number): string | null {
  const dob = parseIsoDate(dateOfBirth);
  if (!dob || !Number.isInteger(age) || age < 0) return null;
  const year = dob.year + age;
  return toIsoDate({ year, month: dob.month, day: Math.min(dob.day, daysInMonth(year, dob.month)) });
}
