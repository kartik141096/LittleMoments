import { opensLabel, opensOnFor, ordinal, timeUntil, unlockProblem } from '@/features/letters/unlock';

describe('letter unlock helpers', () => {
  const dob = '2026-04-01';
  const today = '2026-12-02';

  it('resolves opening dates', () => {
    expect(opensOnFor({ type: 'AGE', age: 18 }, dob)).toBe('2044-04-01');
    expect(opensOnFor({ type: 'DATE', date: '2030-01-01' }, dob)).toBe('2030-01-01');
    expect(opensOnFor({ type: 'NONE' }, dob)).toBeNull();
  });

  it('validates like the server', () => {
    expect(unlockProblem({ type: 'DATE', date: today }, dob, today)).toMatch(/after today/);
    expect(unlockProblem({ type: 'DATE', date: '2026-12-03' }, dob, today)).toBeNull();
    expect(unlockProblem({ type: 'AGE', age: 0 }, dob, today)).toMatch(/haven’t reached/);
    expect(unlockProblem({ type: 'AGE', age: 1 }, dob, today)).toBeNull();
  });

  it('writes warm labels', () => {
    expect(opensLabel({ type: 'AGE', age: 18, opensOn: '2044-04-01' }, 'Mila')).toBe('Friday, 1 April 2044 — when Mila turns 18');
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(22)).toBe('22nd');
    expect(timeUntil('2044-04-01', today)).toBe('in 17 years');
    expect(timeUntil('2026-12-03', today)).toBe('tomorrow');
  });
});
