import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateAge, formatAge, formatLongDate, isMonthiversary, isValidIsoDate } from './dates';
import { tagSlug, tagDisplayName } from './tags';

test('calculateAge handles month-end borrowing', () => {
  assert.deepEqual(calculateAge('2026-01-31', '2026-03-01'), { years: 0, months: 1, days: 1, totalDays: 29 });
  assert.equal(calculateAge('2026-05-01', '2026-04-01'), null);
});

test('formatAge produces warm labels', () => {
  assert.equal(formatAge('2026-12-01', '2026-12-01'), 'born today');
  assert.equal(formatAge('2026-11-25', '2026-12-01'), '6 days old');
  assert.equal(formatAge('2026-11-01', '2026-11-22'), '3 weeks old');
  assert.equal(formatAge('2026-04-01', '2026-12-01'), '8 months old');
  assert.equal(formatAge('2025-09-01', '2026-12-01'), '1 year and 3 months old');
  assert.equal(formatAge('2021-09-01', '2026-12-01'), '5 years old');
  assert.equal(formatAge('2027-01-01', '2026-12-01'), 'arriving soon');
});

test('isMonthiversary', () => {
  assert.equal(isMonthiversary('2026-04-01', '2026-12-01'), true);
  assert.equal(isMonthiversary('2026-04-02', '2026-12-01'), false);
});

test('date validation and formatting', () => {
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('2028-02-29'), true);
  assert.equal(formatLongDate('2026-12-01'), 'Tuesday, 1 December 2026');
  assert.equal(formatLongDate('2026-12-01', { relative: true, now: new Date(2026, 11, 1) }), 'Today');
});

test('tag normalisation', () => {
  assert.equal(tagSlug('  #First  Steps! '), 'first-steps');
  assert.equal(tagDisplayName('  #First   Steps '), 'First Steps');
});

test('birthdayAtAge handles leap-day birthdays', () => {
  const { birthdayAtAge } = require('./dates') as typeof import('./dates');
  assert.equal(birthdayAtAge('2026-04-01', 18), '2044-04-01');
  assert.equal(birthdayAtAge('2028-02-29', 1), '2029-02-28');
  assert.equal(birthdayAtAge('2028-02-29', 4), '2032-02-29');
  assert.equal(birthdayAtAge('nope', 4), null);
});
