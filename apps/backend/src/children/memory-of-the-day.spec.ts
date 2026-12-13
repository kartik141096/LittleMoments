import { selectMemoryOfTheDay } from './memory-of-the-day';
import { buildSuggestions } from './children.service';

const m = (id: string, occurredAt: string) => ({ id, occurredAt });

describe('selectMemoryOfTheDay', () => {
  const today = '2026-12-01';

  it('returns null when there is nothing older than today', () => {
    expect(selectMemoryOfTheDay([], today, 'c')).toBeNull();
    expect(selectMemoryOfTheDay([m('a', today)], today, 'c')).toBeNull();
  });

  it('prefers the same calendar day in a previous year', () => {
    const pick = selectMemoryOfTheDay(
      [m('a', '2026-11-01'), m('b', '2025-12-01'), m('c', '2026-11-30')],
      today,
      'child',
    );
    expect(pick).toEqual({ id: 'b', label: 'On this day, 1 year ago' });
    expect(selectMemoryOfTheDay([m('z', '2023-12-01')], today, 'child')!.label).toBe('On this day, 3 years ago');
  });

  it('then the same day of the month in a previous month', () => {
    expect(selectMemoryOfTheDay([m('a', '2026-11-01'), m('c', '2026-11-30')], today, 'child')).toEqual({
      id: 'a',
      label: '1 month ago today',
    });
    expect(selectMemoryOfTheDay([m('a', '2025-07-01')], today, 'child')!.label).toBe('17 months ago today');
  });

  it('otherwise picks any older memory, stable for the day but varying across days', () => {
    const items = Array.from({ length: 30 }, (_, i) => m(`id-${String(i).padStart(2, '0')}`, `2026-10-${String(i + 2).padStart(2, '0')}`));
    const first = selectMemoryOfTheDay(items, '2026-12-01', 'child')!;
    expect(selectMemoryOfTheDay([...items].reverse(), '2026-12-01', 'child')).toEqual(first); // order-independent
    expect(first.label).toMatch(/^A moment from \d{1,2} Oct 2026$/);
    const picks = new Set(['2026-12-01', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map((d) => selectMemoryOfTheDay(items, d, 'child')!.id));
    expect(picks.size).toBeGreaterThan(1);
  });

  it('never picks future memories', () => {
    expect(selectMemoryOfTheDay([m('future', '2027-12-01')], today, 'child')).toBeNull();
  });
});

describe('buildSuggestions', () => {
  const base = { name: 'Millie', dateOfBirth: '2026-04-01', today: '2026-12-01', totalMemories: 5, memoriesThisWeek: 0 };

  it('celebrates monthiversaries and nudges gently', () => {
    expect(buildSuggestions(base)).toEqual([
      { id: 'monthiversary', message: 'Millie is 8 months old today — a lovely day for a memory.' },
      { id: 'add-this-week', message: 'Add a little moment from this week.' },
    ]);
  });

  it('says nothing when there is nothing to say', () => {
    expect(buildSuggestions({ ...base, today: '2026-12-02', memoriesThisWeek: 3 })).toEqual([]);
  });

  it('welcomes a first memory and wishes happy birthday', () => {
    const s = buildSuggestions({ ...base, dateOfBirth: '2025-12-01', totalMemories: 0 });
    expect(s.map((x) => x.id)).toEqual(['birthday', 'first-memory']);
    expect(s[0].message).toBe('Happy birthday, Millie! 1 year old today — a lovely day for a memory.');
  });
});
