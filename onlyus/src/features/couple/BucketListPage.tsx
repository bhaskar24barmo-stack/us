import { Check, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListSkeleton, ListStateBanner } from '@/components/ListStateGuard';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { COPY } from '@/copy';
import { supabase } from '@/lib/supabase';
import { UUID_RE } from '@/services/connectionEngine';
import { playSoftChime, triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';

interface BucketItem {
  id: string;
  title: string;
  doneBy: string | null;
  doneAt: string | null;
}

const STORAGE = 'onlyus.bucket.v1';

function loadCachedBucket(): BucketItem[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) || '[]') as BucketItem[];
  } catch {
    return [];
  }
}

export default function BucketListPage() {
  const navigate = useNavigate();
  const { currentUserRole, conversationId, profiles, pairCode } = useAppStore();
  const me = profiles[currentUserRole ?? 'me'];
  const hasRemoteConv = Boolean(supabase && UUID_RE.test(conversationId));
  const [items, setItems] = useState<BucketItem[]>(() => loadCachedBucket());
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(() => Boolean(supabase) && loadCachedBucket().length === 0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Fetch from Supabase on mount and listen to realtime updates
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
          .from('bucket_list_items')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: false });

        if (!mounted) return;
        if (error) {
          setSyncError(COPY.errors.syncLoad);
          setLoading(false);
          return;
        }
        if (data) {
          const mapped: BucketItem[] = data.map((d: { id: string; title: string; done_at: string | null; done_by: string | null }) => {
            const partnerRole = currentUserRole === 'me' ? 'partner' : 'me';
            const partnerName = profiles[partnerRole].display_name;
            const doneName = d.done_by === me.id ? me.display_name : d.done_by ? partnerName : null;
            return {
              id: d.id,
              title: d.title,
              doneBy: doneName,
              doneAt: d.done_at ? d.done_at.slice(0, 10) : null,
            };
          });
          setItems(mapped);
          setSyncError(null);
          localStorage.setItem(STORAGE, JSON.stringify(mapped));
        }
      } catch (err) {
        console.warn('Failed to fetch remote bucket list:', err);
        if (mounted) setSyncError(COPY.errors.syncLoad);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void fetchRemote();

    const channel = supabase
      .channel(`realtime-bucket-${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bucket_list_items', filter: `conversation_id=eq.${conversationId}` },
        () => {
          void fetchRemote();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [conversationId, currentUserRole, me.id, me.display_name, profiles, retryTick]);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;

    playSoftChime('harp');
    triggerHeartbeatHaptic();

    const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `b-${Date.now()}`;
    const newItem: BucketItem = { id: newId, title: draft.trim(), doneBy: null, doneAt: null };
    const next = [newItem, ...items];
    setItems(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));
    setDraft('');

    if (hasRemoteConv && supabase && UUID_RE.test(me.id)) {
      try {
        await supabase.from('bucket_list_items').insert({
          id: newId,
          conversation_id: conversationId,
          title: newItem.title,
          created_by: me.id,
          sort: 0,
        });
      } catch (err) {
        console.warn('Failed to insert bucket item into Supabase:', err);
      }
    }
  }

  async function toggleItem(id: string) {
    playSoftChime('receive');
    triggerHeartbeatHaptic();

    const current = items.find((x) => x.id === id);
    const isDone = Boolean(current?.doneAt);

    const next = items.map((x) =>
      x.id === id
        ? {
            ...x,
            doneBy: isDone ? null : me.display_name,
            doneAt: isDone ? null : new Date().toISOString().slice(0, 10),
          }
        : x
    );
    setItems(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    if (supabase) {
      try {
        await supabase
          .from('bucket_list_items')
          .update({
            done_at: isDone ? null : new Date().toISOString(),
            done_by: isDone ? null : me.id,
          })
          .eq('id', id);
      } catch (err) {
        console.warn('Failed to update bucket item in Supabase:', err);
      }
    }
  }

  async function deleteItem(id: string) {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    if (supabase) {
      try {
        await supabase.from('bucket_list_items').delete().eq('id', id);
      } catch (err) {
        console.warn('Failed to delete bucket item from Supabase:', err);
      }
    }
  }

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.bucketList.title}</span>}
        subtitle={COPY.bucketList.subtitle}
        onBack={() => navigate(-1)}
      />

      <div className="max-w-3xl mx-auto px-4 md:px-8 pt-4 space-y-5">
        <form onSubmit={addItem} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a dream or date idea…"
            className="flex-1 min-h-[44px] rounded-[12px] surface-card px-4 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <Button type="submit" variant="primary" size="md" className="shrink-0 text-xs">
            <Plus className="h-4 w-4" /> {COPY.actions.add}
          </Button>
        </form>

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

        {hasRemoteConv && loading && items.length === 0 ? (
          <ListSkeleton variant="list" count={3} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="✨"
            title={COPY.bucketList.emptyTitle}
            description={COPY.bucketList.emptyDesc}
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <Card key={item.id} variant="surface" className="p-3.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="flex items-center gap-3 flex-1 text-left min-w-0 min-h-[44px]"
                >
                  <span
                    className={`h-6 w-6 rounded-[8px] border flex items-center justify-center shrink-0 transition-colors ${
                      item.doneAt
                        ? 'bg-[var(--semantic-success)] border-transparent text-white'
                        : 'border-[var(--border-strong)] surface-sunken'
                    }`}
                  >
                    {item.doneAt && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-sm truncate font-medium ${
                        item.doneAt
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </div>
                    {item.doneAt && (
                      <div className="text-[11px] text-[var(--semantic-success)]">
                        Completed by {item.doneBy} &middot; {item.doneAt}
                      </div>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem(item.id)}
                  aria-label="Delete"
                  className="min-h-[44px] min-w-[44px] p-2 rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-danger)] transition-colors flex items-center justify-center shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
