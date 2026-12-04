import { ArrowLeft, Plus, Timer, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListSkeleton, ListStateBanner } from '@/components/ListStateGuard';
import RealEmoji from '@/components/RealEmoji';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { COPY } from '@/copy';
import { countdownLabel } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { UUID_RE } from '@/services/connectionEngine';
import { playSoftChime, triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';

interface LocalCountdown {
  id: string;
  title: string;
  targetAt: string;
  emoji: string;
  repeatYearly: boolean;
}

const STORAGE = 'onlyus.countdowns.v1';

function loadCachedCountdowns(): LocalCountdown[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) || '[]') as LocalCountdown[];
  } catch {
    return [];
  }
}

export default function CountdownsPage() {
  const navigate = useNavigate();
  const { currentUserRole, conversationId, profiles, world, pairCode } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const hasRemoteConv = Boolean(supabase && UUID_RE.test(conversationId));

  const [items, setItems] = useState<LocalCountdown[]>(() => loadCachedCountdowns());
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [emoji, setEmoji] = useState('💖');
  const [nowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(() => Boolean(supabase) && loadCachedCountdowns().length === 0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Load from Supabase on mount and subscribe to realtime updates
  useEffect(() => {
    let mounted = true;
    if (!supabase || !UUID_RE.test(conversationId)) {
      return;
    }

    async function fetchRemote() {
      if (!supabase || !UUID_RE.test(conversationId)) return;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session?.user?.id) {
          if (mounted) setLoading(false);
          return;
        }
        const { data, error } = await supabase
          .from('countdowns')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('target_at', { ascending: true });

        if (!mounted) return;
        if (error) {
          setSyncError(COPY.errors.syncLoad);
          setLoading(false);
          return;
        }
        if (data) {
          const mapped: LocalCountdown[] = data.map((d: { id: string; title: string; target_at: string; emoji: string; repeat_yearly: boolean }) => ({
            id: d.id,
            title: d.title,
            targetAt: d.target_at.slice(0, 10),
            emoji: d.emoji || '💖',
            repeatYearly: d.repeat_yearly,
          }));
          setItems(mapped);
          setSyncError(null);
          localStorage.setItem(STORAGE, JSON.stringify(mapped));
        }
      } catch (err) {
        console.warn('Failed to fetch remote countdowns:', err);
        if (mounted) setSyncError(COPY.errors.syncLoad);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void fetchRemote();

    const channel = supabase
      .channel(`realtime-countdowns-${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'countdowns', filter: `conversation_id=eq.${conversationId}` },
        () => {
          void fetchRemote();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [conversationId, retryTick]);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return;

    playSoftChime('harp');
    triggerHeartbeatHaptic();

    const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `cd-${Date.now()}`;
    const newItem: LocalCountdown = {
      id: newId,
      title: title.trim(),
      targetAt: date,
      emoji: emoji.trim() || '💖',
      repeatYearly: true,
    };

    const next = [newItem, ...items];
    setItems(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    setTitle('');
    setDate('');

    // Sync to Supabase
    if (hasRemoteConv && supabase && UUID_RE.test(me.id)) {
      try {
        await supabase.from('countdowns').insert({
          id: newId,
          conversation_id: conversationId,
          title: newItem.title,
          target_at: new Date(newItem.targetAt).toISOString(),
          emoji: newItem.emoji,
          repeat_yearly: true,
          created_by: me.id,
        });
      } catch (err) {
        console.warn('Failed to insert countdown into Supabase:', err);
      }
    }
  }

  async function deleteItem(id: string) {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    if (supabase) {
      try {
        await supabase.from('countdowns').delete().eq('id', id);
      } catch (err) {
        console.warn('Failed to delete countdown from Supabase:', err);
      }
    }
  }

  function daysLeft(target: string) {
    return countdownLabel(target, new Date(nowMs));
  }

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.countdowns.title}</span>}
        subtitle="Anniversaries, trips & special days"
        left={
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        }
      />

      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-4 space-y-6">
      <ListStateBanner
        error={syncError}
        onRetry={() => {
          setSyncError(null);
          setLoading(true);
          setRetryTick((n) => n + 1);
        }}
        showUnpaired
        paired={Boolean(pairCode)}
      />

      {/* Anniversary Card */}
      <Card variant="glow" className="flex items-center justify-between text-left">
        <div className="flex items-center gap-3">
          <RealEmoji emoji="💍" size={24} />
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">{COPY.home.anniversary}</div>
            <div className="text-xs text-[var(--text-muted)] tabular-nums">{world.anniversaryDate}</div>
          </div>
        </div>
        <Timer className="h-5 w-5 text-[var(--accent-primary)]" />
      </Card>

      <Card variant="glass" className="space-y-3 text-left">
        <form onSubmit={addItem} className="space-y-3">
          <div className="flex gap-2">
            <input
              value={emoji}
              onChange={(e) => setEmoji(e.target.value.slice(0, 4))}
              className="w-14 min-h-[44px] text-center rounded-[12px] surface-sunken py-2 text-base outline-none"
            />
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Birthday, trip, date night..."
              className="flex-1 min-h-[44px] rounded-[12px] surface-sunken px-3.5 text-sm outline-none focus:border-[var(--accent-primary)] text-[var(--text-primary)]"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="flex-1 min-h-[44px] rounded-[12px] surface-sunken px-3.5 text-sm outline-none text-[var(--text-primary)]"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="rounded-[12px] flex items-center gap-1.5 text-xs shrink-0"
            >
              <Plus className="h-4 w-4" /> {COPY.actions.add}
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-2.5">
        {hasRemoteConv && loading && items.length === 0 ? (
          <ListSkeleton variant="list" count={3} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="⏳"
            title={COPY.countdowns.emptyTitle}
            description={COPY.countdowns.emptyDesc}
          />
        ) : (
          items.map((item) => (
            <Card key={item.id} variant="glass" className="flex items-center justify-between text-left">
              <div className="flex items-center gap-3 min-w-0">
                <RealEmoji emoji={item.emoji || '💖'} size={22} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{item.title}</div>
                  <div className="text-xs text-[var(--text-muted)] tabular-nums">{item.targetAt}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] text-xs font-semibold tabular-nums">
                  {daysLeft(item.targetAt)}
                </span>
                <button
                  type="button"
                  onClick={() => deleteItem(item.id)}
                  aria-label="Delete countdown"
                  className="min-h-[44px] min-w-[44px] p-2 rounded-[12px] text-[var(--text-muted)] hover:text-rose-400 transition-colors flex items-center justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))
        )}
      </div>
      </div>
    </div>
  );
}
