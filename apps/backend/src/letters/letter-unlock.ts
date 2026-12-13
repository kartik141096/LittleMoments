// Pure rules for sealing letters (unit-tested in letter-unlock.spec.ts). No I/O here.
//
// "Today" is always the server's calendar date (`todayIsoDate()`, i.e. the server process's
// timezone — UTC in our containers). Clients never decide whether a letter is open.
import { HttpStatus } from '@nestjs/common';
import {
  birthdayAtAge,
  calculateAge,
  ErrorCodes,
  isValidIsoDate,
  LETTER_UNLOCK_MAX_AGE,
  type LetterUnlockType,
} from '@little-moments/shared';
import { ApiError } from '../common/api-error';
import type { ChildAccess } from '../access/access-rules';

/** How far ahead a DATE seal may be set. */
export const LETTER_UNLOCK_MAX_YEARS_AHEAD = 100;

/** Loosely-typed input as it arrives from the DTO (shape checked here, not by class-validator). */
export interface RawUnlockInput {
  type: LetterUnlockType;
  date?: unknown;
  age?: unknown;
}

/** What gets stored on the Letter row. */
export interface StoredUnlock {
  unlockType: LetterUnlockType;
  unlockAge: number | null;
  /** Resolved date (DATE, or the birthday for AGE); null for NONE. Kept for indexing. */
  unlockDate: string | null;
}

export const invalidUnlock = (message: string) =>
  new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.INVALID_UNLOCK, message);

/**
 * Validates an unlock choice against the child's date of birth and the server's today, and
 * resolves it to the stored columns. Throws 422 INVALID_UNLOCK with a warm message.
 */
export function resolveUnlock(input: RawUnlockInput, childDateOfBirth: string, today: string): StoredUnlock {
  switch (input.type) {
    case 'NONE':
      return { unlockType: 'NONE', unlockAge: null, unlockDate: null };

    case 'DATE': {
      const date = input.date;
      if (typeof date !== 'string' || !isValidIsoDate(date)) {
        throw invalidUnlock('Please choose a valid date for this letter to open.');
      }
      if (date <= today) {
        throw invalidUnlock('A sealed letter needs to open on a day in the future — please choose a later date.');
      }
      const latest = birthdayAtAge(today, LETTER_UNLOCK_MAX_YEARS_AHEAD)!;
      if (date > latest) {
        throw invalidUnlock(`Please choose a date within the next ${LETTER_UNLOCK_MAX_YEARS_AHEAD} years.`);
      }
      return { unlockType: 'DATE', unlockAge: null, unlockDate: date };
    }

    case 'AGE': {
      const age = input.age;
      if (typeof age !== 'number' || !Number.isInteger(age) || age < 0) {
        throw invalidUnlock('Please choose the age (in whole years) when this letter should open.');
      }
      if (age > LETTER_UNLOCK_MAX_AGE) {
        throw invalidUnlock(`Please choose an age up to ${LETTER_UNLOCK_MAX_AGE}.`);
      }
      // Before the birth calculateAge is null: any age whose birthday is still ahead is fine.
      const current = calculateAge(childDateOfBirth, today);
      if (current && age <= current.years) {
        throw invalidUnlock(
          `Your child is already ${current.years} — please choose an age they haven't reached yet.`,
        );
      }
      const opensOn = birthdayAtAge(childDateOfBirth, age);
      if (!opensOn || opensOn <= today) {
        throw invalidUnlock("Please choose an age they haven't reached yet.");
      }
      return { unlockType: 'AGE', unlockAge: age, unlockDate: opensOn };
    }

    default:
      throw invalidUnlock('Please choose when this letter should open.');
  }
}

/**
 * New `sealedAt` after an unlock change: set when a seal starts (from NONE), kept while it stays
 * sealed (only the date/age changed), cleared when set back to NONE.
 */
export function nextSealedAt(previous: { unlockType: LetterUnlockType; sealedAt: Date | null } | null, next: LetterUnlockType, now: Date): Date | null {
  if (next === 'NONE') return null;
  if (previous && previous.unlockType !== 'NONE' && previous.sealedAt) return previous.sealedAt;
  return now;
}

export interface LetterUnlockFields {
  unlockType: LetterUnlockType;
  unlockAge: number | null;
  unlockDate: string | null;
}

/**
 * The calendar date a letter opens, resolved at read time. AGE letters always use the child's
 * CURRENT date of birth, so correcting the DOB moves the date.
 */
export function opensOnFor(letter: LetterUnlockFields, childDateOfBirth: string): string | null {
  switch (letter.unlockType) {
    case 'NONE':
      return null;
    case 'DATE':
      return letter.unlockDate;
    case 'AGE':
      return letter.unlockAge === null ? letter.unlockDate : birthdayAtAge(childDateOfBirth, letter.unlockAge);
  }
}

/** Sealed while the opening date is strictly after the server's today. */
export function isSealed(opensOn: string | null, today: string): boolean {
  return opensOn !== null && opensOn > today;
}

export interface LetterViewer {
  userId: string;
  access: ChildAccess;
}

/**
 * THE single decision point for "may this viewer see the contents (content, excerpt,
 * attachments) of this letter right now?" — see docs/SECURITY.md.
 *
 * - A letter that has opened is readable by anyone allowed to see the letter at all.
 * - While sealed, only the child's owner and the letter's author may read it (the owner
 *   choosing to open it early is the app's "Read it now"). Everyone else — e.g. family members
 *   once Phase 6 sharing exists — must never receive the contents before it opens.
 *
 * Lists additionally hide the excerpt of every sealed letter regardless of viewer.
 */
export function isSealedFor(viewer: LetterViewer, letter: { authorId: string; opensOn: string | null }, today: string): boolean {
  if (!isSealed(letter.opensOn, today)) return false;
  if (viewer.access.role === 'OWNER') return false;
  if (letter.authorId === viewer.userId) return false;
  return true;
}
