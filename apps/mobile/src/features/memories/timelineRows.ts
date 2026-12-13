import { formatMonthLabel, monthKey, type MemorySummaryDto } from '@little-moments/shared';

export type Row =
  | { kind: 'header'; key: string; label: string }
  | { kind: 'item'; key: string; memory: MemorySummaryDto; showDate: boolean };

/** Flatten memories into month headers + items; only the first memory of a day shows its date. */
export function buildRows(memories: MemorySummaryDto[]): Row[] {
  const rows: Row[] = [];
  let currentMonth = '';
  let currentDay = '';
  for (const m of memories) {
    const month = monthKey(m.occurredAt);
    if (month !== currentMonth) {
      currentMonth = month;
      currentDay = '';
      rows.push({ kind: 'header', key: `h-${month}`, label: formatMonthLabel(month) });
    }
    rows.push({ kind: 'item', key: m.id, memory: m, showDate: m.occurredAt !== currentDay });
    currentDay = m.occurredAt;
  }
  return rows;
}
