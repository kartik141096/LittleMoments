import type { MemorySummaryDto } from '@little-moments/shared';
import { buildRows } from '@/features/memories/timelineRows';
import { ageSentence } from '@/features/children/copy';

const mem = (id: string, occurredAt: string): MemorySummaryDto => ({
  id,
  childId: 'c',
  title: id,
  excerpt: null,
  occurredAt,
  visibility: 'PRIVATE',
  cover: null,
  tags: [],
  counts: { photo: 0, video: 0, audio: 0 },
  createdAt: '2026-12-01T00:00:00Z',
});

it('groups memories by month and shows a date once per day', () => {
  const rows = buildRows([mem('a', '2026-12-03'), mem('b', '2026-12-03'), mem('c', '2026-11-30')]);
  expect(rows.map((r) => (r.kind === 'header' ? r.label : `${r.key}:${r.showDate}`))).toEqual([
    'December 2026',
    'a:true',
    'b:false',
    'November 2026',
    'c:true',
  ]);
});

it('writes a warm age sentence', () => {
  expect(ageSentence('Mila', '2026-04-01', new Date(2026, 11, 1))).toBe('Mila is 8 months old today.');
  expect(ageSentence('Mila', '2026-04-02', new Date(2026, 11, 1))).toBe('Mila is 7 months old.');
  expect(ageSentence('Mila', '2026-12-01', new Date(2026, 11, 1))).toBe('Mila was born today.');
});
