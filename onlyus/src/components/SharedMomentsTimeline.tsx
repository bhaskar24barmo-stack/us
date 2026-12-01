import { useMemo } from 'react';
import { BookHeart, CheckSquare, Image, Sparkles } from 'lucide-react';
import { Card } from '@/design-system/Card';
import { useAppStore } from '@/stores/useAppStore';

interface TimelineEntry {
  id: string;
  date: string;
  title: string;
  kind: 'memory' | 'bucket' | 'journal' | 'photo';
}

export default function SharedMomentsTimeline() {
  const { messages, world } = useAppStore();

  const items = useMemo<TimelineEntry[]>(() => {
    const combined: TimelineEntry[] = [];

    for (const mem of world.memories) {
      combined.push({
        id: `mem-${mem.id}`,
        date: mem.date.slice(0, 10),
        title: mem.title || 'Saved Memory',
        kind: 'memory',
      });
    }

    for (const msg of messages) {
      if (!msg.deleted_at && msg.media && (msg.kind === 'image' || msg.kind === 'video')) {
        combined.push({
          id: `msg-${msg.id}`,
          date: msg.created_at.slice(0, 10),
          title: msg.media.caption || msg.body || 'Shared Snap',
          kind: 'photo',
        });
      }
    }

    try {
      const bucket = JSON.parse(localStorage.getItem('onlyus.bucket.v1') || '[]') as Array<{
        id: string;
        title: string;
        done_at?: string | null;
      }>;
      for (const b of bucket) {
        if (b.done_at) {
          combined.push({
            id: `bkt-${b.id}`,
            date: b.done_at.slice(0, 10),
            title: `Completed: ${b.title}`,
            kind: 'bucket',
          });
        }
      }
    } catch {
      // ignore storage errors
    }

    try {
      const journal = JSON.parse(localStorage.getItem('onlyus.journal.v1') || '[]') as Array<{
        id: string;
        title?: string;
        body?: string;
        created_at: string;
      }>;
      for (const j of journal.slice(0, 8)) {
        combined.push({
          id: `jrn-${j.id}`,
          date: (j.created_at || new Date().toISOString()).slice(0, 10),
          title: j.title || (j.body ? j.body.slice(0, 48) : 'Journal Letter'),
          kind: 'journal',
        });
      }
    } catch {
      // ignore storage errors
    }

    return combined.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  }, [messages, world.memories]);

  return (
    <Card className="space-y-3 text-left">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
            Shared Moments
          </div>
          <div className="font-serif-love text-lg text-[var(--text-primary)]">Timeline</div>
        </div>
        <span className="text-xs text-[var(--text-muted)] tabular-nums">{items.length} recent</span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          Photos, journal letters, and completed bucket-list adventures appear here together.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((entry) => {
            const Icon =
              entry.kind === 'bucket'
                ? CheckSquare
                : entry.kind === 'journal'
                ? BookHeart
                : entry.kind === 'memory'
                ? Sparkles
                : Image;
            return (
              <div
                key={entry.id}
                className="flex items-center gap-3 p-2.5 rounded-[12px] surface-sunken"
              >
                <Icon className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {entry.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {new Date(entry.date).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
