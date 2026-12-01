import { useMemo } from 'react';
import { useAppStore } from '@/stores/useAppStore';

/**
 * Calm 12-week relationship activity dot-matrix summarizing shared moments, notes, and messages.
 */
export default function ConnectionRhythm() {
  const { messages, world } = useAppStore();

  const weeks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of messages) {
      if (m.deleted_at) continue;
      const day = m.created_at.slice(0, 10);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    for (const mem of world.memories) {
      if (!mem.date) continue;
      counts.set(mem.date.slice(0, 10), (counts.get(mem.date.slice(0, 10)) ?? 0) + 2);
    }

    const today = new Date();
    const grid: Array<Array<{ key: string; count: number }>> = [];
    const totalDays = 12 * 7;
    const start = new Date(today);
    start.setDate(today.getDate() - (totalDays - 1));

    for (let w = 0; w < 12; w++) {
      const col: Array<{ key: string; count: number }> = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = cur.toISOString().slice(0, 10);
        col.push({ key, count: counts.get(key) ?? 0 });
      }
      grid.push(col);
    }
    return grid;
  }, [messages, world.memories]);

  const activeDays = useMemo(
    () => weeks.flat().filter((d) => d.count > 0).length,
    [weeks]
  );

  return (
    <div className="surface-card rounded-[24px] p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--text-muted)]">
            Connection Rhythm
          </div>
          <div className="font-serif-love text-lg text-[var(--text-primary)] mt-0.5">
            Past 12 Weeks Together
          </div>
        </div>
        <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums px-2.5 py-1 rounded-full surface-sunken">
          {activeDays} active days
        </span>
      </div>

      <div className="grid grid-cols-12 gap-1.5 pt-1" role="img" aria-label={`Activity grid showing ${activeDays} active days over 12 weeks`}>
        {weeks.map((col, wIdx) => (
          <div key={wIdx} className="grid grid-rows-7 gap-1.5">
            {col.map((cell) => {
              const level =
                cell.count === 0
                  ? 'opacity-20 bg-[var(--text-muted)]'
                  : cell.count === 1
                  ? 'opacity-45 bg-[var(--accent-primary)]'
                  : cell.count <= 3
                  ? 'opacity-75 bg-[var(--accent-primary)]'
                  : 'opacity-100 bg-[var(--accent-primary)]';
              return (
                <span
                  key={cell.key}
                  title={`${cell.key}: ${cell.count} moment${cell.count === 1 ? '' : 's'}`}
                  className={`h-3 w-full rounded-[4px] transition-opacity ${level}`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
