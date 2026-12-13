import { ErrorCodes, LETTER_UNLOCK_MAX_AGE } from '@little-moments/shared';
import type { ChildAccess } from '../access/access-rules';
import { ApiError } from '../common/api-error';
import { isSealed, isSealedFor, nextSealedAt, opensOnFor, resolveUnlock } from './letter-unlock';
import { toLetterSummary, LetterSummaryRow } from './letter.mapper';

const TODAY = '2026-12-02';
const DOB = '2023-06-15'; // 3 years old on TODAY

function expectInvalid(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).getStatus()).toBe(422);
    expect((e as ApiError).code).toBe(ErrorCodes.INVALID_UNLOCK);
    return;
  }
  throw new Error('expected INVALID_UNLOCK');
}

describe('resolveUnlock', () => {
  it('NONE stores nothing', () => {
    expect(resolveUnlock({ type: 'NONE' }, DOB, TODAY)).toEqual({ unlockType: 'NONE', unlockAge: null, unlockDate: null });
  });

  describe('DATE', () => {
    it('rejects past dates and today', () => {
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: '2026-12-01' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: TODAY }, DOB, TODAY));
    });
    it('accepts a future date', () => {
      expect(resolveUnlock({ type: 'DATE', date: '2026-12-03' }, DOB, TODAY)).toEqual({
        unlockType: 'DATE',
        unlockAge: null,
        unlockDate: '2026-12-03',
      });
    });
    it('rejects invalid dates, missing dates and dates more than 100 years ahead', () => {
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: '2027-02-30' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: 'soon' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'DATE' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: 20270101 }, DOB, TODAY));
      expect(resolveUnlock({ type: 'DATE', date: '2126-12-02' }, DOB, TODAY).unlockDate).toBe('2126-12-02');
      expectInvalid(() => resolveUnlock({ type: 'DATE', date: '2126-12-03' }, DOB, TODAY));
    });
  });

  describe('AGE', () => {
    it('rejects ages the child has already reached', () => {
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: 3 }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: 0 }, DOB, TODAY));
    });
    it('resolves a future age to that birthday', () => {
      expect(resolveUnlock({ type: 'AGE', age: 18 }, DOB, TODAY)).toEqual({ unlockType: 'AGE', unlockAge: 18, unlockDate: '2041-06-15' });
      expect(resolveUnlock({ type: 'AGE', age: 4 }, DOB, TODAY).unlockDate).toBe('2027-06-15');
    });
    it('rejects non-integers, negatives and ages above the maximum', () => {
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: 4.5 }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: -1 }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: '18' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'AGE' }, DOB, TODAY));
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: LETTER_UNLOCK_MAX_AGE + 1 }, DOB, TODAY));
      expect(resolveUnlock({ type: 'AGE', age: LETTER_UNLOCK_MAX_AGE }, DOB, TODAY).unlockAge).toBe(LETTER_UNLOCK_MAX_AGE);
    });
    it('on the birthday itself, that age has been reached', () => {
      expectInvalid(() => resolveUnlock({ type: 'AGE', age: 3 }, '2023-12-02', TODAY));
      expect(resolveUnlock({ type: 'AGE', age: 4 }, '2023-12-03', TODAY).unlockDate).toBe('2027-12-03'); // still 2 today
      expect(resolveUnlock({ type: 'AGE', age: 3 }, '2023-12-03', TODAY).unlockDate).toBe('2026-12-03');
    });
    it('leap-day birthdays open on 28 Feb in non-leap years and 29 Feb in leap years', () => {
      expect(resolveUnlock({ type: 'AGE', age: 5 }, '2024-02-29', TODAY).unlockDate).toBe('2029-02-28');
      expect(resolveUnlock({ type: 'AGE', age: 4 }, '2024-02-29', TODAY).unlockDate).toBe('2028-02-29');
      // Turning 3 on 28 Feb 2027 → age 2 now, so 3 is allowed
      expect(resolveUnlock({ type: 'AGE', age: 3 }, '2024-02-29', TODAY).unlockDate).toBe('2027-02-28');
    });
    it('allows age 0 before the birth (expecting parents)', () => {
      expect(resolveUnlock({ type: 'AGE', age: 0 }, '2027-03-01', TODAY).unlockDate).toBe('2027-03-01');
      expect(resolveUnlock({ type: 'AGE', age: 1 }, '2027-03-01', TODAY).unlockDate).toBe('2028-03-01');
    });
  });
});

describe('opensOnFor / isSealed', () => {
  it('AGE letters follow the CURRENT date of birth (a DOB change moves the date)', () => {
    const letter = { unlockType: 'AGE' as const, unlockAge: 18, unlockDate: '2041-06-15' };
    expect(opensOnFor(letter, '2023-06-15')).toBe('2041-06-15');
    expect(opensOnFor(letter, '2023-07-01')).toBe('2041-07-01');
  });
  it('DATE uses the stored date; NONE never opens/seals', () => {
    expect(opensOnFor({ unlockType: 'DATE', unlockAge: null, unlockDate: '2030-01-01' }, DOB)).toBe('2030-01-01');
    expect(opensOnFor({ unlockType: 'NONE', unlockAge: null, unlockDate: null }, DOB)).toBeNull();
  });
  it('is sealed only while the opening date is strictly after today', () => {
    expect(isSealed(null, TODAY)).toBe(false);
    expect(isSealed('2026-12-01', TODAY)).toBe(false);
    expect(isSealed(TODAY, TODAY)).toBe(false); // opens on the day itself
    expect(isSealed('2026-12-03', TODAY)).toBe(true);
  });
});

describe('nextSealedAt', () => {
  const earlier = new Date('2026-01-01T00:00:00Z');
  const now = new Date('2026-12-02T10:00:00Z');
  it('sets sealedAt when a seal starts', () => {
    expect(nextSealedAt(null, 'DATE', now)).toBe(now);
    expect(nextSealedAt({ unlockType: 'NONE', sealedAt: null }, 'AGE', now)).toBe(now);
  });
  it('keeps the original sealedAt when only the date/age changes', () => {
    expect(nextSealedAt({ unlockType: 'DATE', sealedAt: earlier }, 'DATE', now)).toBe(earlier);
    expect(nextSealedAt({ unlockType: 'DATE', sealedAt: earlier }, 'AGE', now)).toBe(earlier);
  });
  it('clears sealedAt when set back to NONE', () => {
    expect(nextSealedAt({ unlockType: 'DATE', sealedAt: earlier }, 'NONE', now)).toBeNull();
  });
});

describe('isSealedFor (single decision point for sealed contents)', () => {
  const owner: ChildAccess = { childId: 'c', ownerId: 'owner', role: 'OWNER', member: null };
  const member: ChildAccess = {
    childId: 'c',
    ownerId: 'owner',
    role: 'VIEWER',
    member: { id: 'fm', role: 'VIEWER', canViewShared: true, canUpload: false, canEditOwn: false, canViewAlbums: false, revokedAt: null },
  };
  const sealedLetter = { authorId: 'owner', opensOn: '2030-01-01' };
  const openLetter = { authorId: 'owner', opensOn: '2020-01-01' };

  it('owner and author may read a sealed letter ("Read it now")', () => {
    expect(isSealedFor({ userId: 'owner', access: owner }, sealedLetter, TODAY)).toBe(false);
    expect(isSealedFor({ userId: 'author', access: member }, { authorId: 'author', opensOn: '2030-01-01' }, TODAY)).toBe(false);
  });
  it('anyone else never sees a sealed letter before it opens', () => {
    expect(isSealedFor({ userId: 'granny', access: member }, sealedLetter, TODAY)).toBe(true);
  });
  it('once open, it is readable', () => {
    expect(isSealedFor({ userId: 'granny', access: member }, openLetter, TODAY)).toBe(false);
    expect(isSealedFor({ userId: 'granny', access: member }, { authorId: 'owner', opensOn: null }, TODAY)).toBe(false);
  });
});

describe('toLetterSummary excerpt hiding', () => {
  const owner: ChildAccess = { childId: 'c', ownerId: 'owner', role: 'OWNER', member: null };
  const row = (over: Partial<LetterSummaryRow>): LetterSummaryRow =>
    ({
      id: 'l1',
      childId: 'c',
      authorId: 'owner',
      title: 'For your 18th',
      content: '  Dear Millie,\n\n  today you   laughed.  ',
      category: null,
      writtenAt: new Date('2026-11-30T00:00:00Z'),
      unlockType: 'NONE',
      unlockAge: null,
      unlockDate: null,
      sealedAt: null,
      createdAt: new Date('2026-11-30T10:00:00Z'),
      updatedAt: new Date('2026-11-30T10:00:00Z'),
      deletedAt: null,
      attachments: [],
      child: { dateOfBirth: new Date('2023-06-15T00:00:00Z') },
      ...over,
    }) as LetterSummaryRow;

  it('shows a whitespace-collapsed excerpt for open letters', () => {
    const s = toLetterSummary(row({}), { userId: 'owner', access: owner }, TODAY);
    expect(s.sealed).toBe(false);
    expect(s.excerpt).toBe('Dear Millie, today you laughed.');
    expect(s.unlock).toEqual({ type: 'NONE', date: null, age: null, opensOn: null });
  });

  it('hides the excerpt of a sealed letter, even from the owner', () => {
    const s = toLetterSummary(
      row({ unlockType: 'DATE', unlockDate: new Date('2030-01-01T00:00:00Z'), sealedAt: new Date() }),
      { userId: 'owner', access: owner },
      TODAY,
    );
    expect(s.sealed).toBe(true);
    expect(s.excerpt).toBeNull();
    expect(s.unlock).toEqual({ type: 'DATE', date: '2030-01-01', age: null, opensOn: '2030-01-01' });
  });

  it('resolves AGE letters from the current DOB at read time', () => {
    const s = toLetterSummary(
      row({ unlockType: 'AGE', unlockAge: 18, unlockDate: new Date('2041-06-15T00:00:00Z'), child: { dateOfBirth: new Date('2023-07-01T00:00:00Z') } }),
      { userId: 'owner', access: owner },
      TODAY,
    );
    expect(s.unlock).toEqual({ type: 'AGE', date: null, age: 18, opensOn: '2041-07-01' });
    expect(s.sealed).toBe(true);
    expect(s.excerpt).toBeNull();
  });

  it('caps long excerpts around 200 characters', () => {
    const s = toLetterSummary(row({ content: 'word '.repeat(200) }), { userId: 'owner', access: owner }, TODAY);
    expect(s.excerpt!.length).toBeLessThanOrEqual(201);
    expect(s.excerpt!.endsWith('…')).toBe(true);
  });
});
