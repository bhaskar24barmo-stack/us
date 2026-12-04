import { ArrowLeft, EyeOff, Globe, Heart, Moon, Plus, Trash2 } from 'lucide-react';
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

interface LocalJournalEntry {
  id: string;
  title: string;
  body: string;
  visibility: 'shared' | 'private' | 'midnight';
  authorId: string;
  date: string;
  authorName: string;
}

const STORAGE = 'onlyus.journal.v1';

function loadCachedJournal(): LocalJournalEntry[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) || '[]') as LocalJournalEntry[];
  } catch {
    return [];
  }
}

export default function JournalPage() {
  const navigate = useNavigate();
  const { currentUserRole, conversationId, profiles, pairCode } = useAppStore();
  const me = profiles[currentUserRole ?? 'me'];
  const partner = profiles[currentUserRole === 'me' ? 'partner' : 'me'];
  const hasRemoteConv = Boolean(supabase && UUID_RE.test(conversationId));

  const [entries, setEntries] = useState<LocalJournalEntry[]>(() => loadCachedJournal());
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'shared' | 'private' | 'midnight'>('shared');
  const [loading, setLoading] = useState(() => Boolean(supabase) && loadCachedJournal().length === 0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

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
          .from('journal_entries')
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
          const mapped: LocalJournalEntry[] = data.map((d: { id: string; title: string; body: string; visibility: string; author_id: string; created_at: string }) => ({
            id: d.id,
            title: d.title,
            body: d.body,
            visibility: (d.visibility as 'shared' | 'private' | 'midnight') || 'shared',
            authorId: d.author_id,
            authorName: d.author_id === me.id ? me.display_name : partner.display_name,
            date: new Date(d.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
          }));
          setEntries(mapped);
          setSyncError(null);
          localStorage.setItem(STORAGE, JSON.stringify(mapped));
        }
      } catch (err) {
        console.warn('Failed to fetch remote journal entries:', err);
        if (mounted) setSyncError(COPY.errors.syncLoad);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void fetchRemote();

    const channel = supabase
      .channel(`realtime-journal-${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'journal_entries', filter: `conversation_id=eq.${conversationId}` },
        () => {
          void fetchRemote();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      if (supabase) void supabase.removeChannel(channel);
    };
  }, [conversationId, me.id, me.display_name, partner.display_name, retryTick]);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    playSoftChime('harp');
    triggerHeartbeatHaptic();

    const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `j-${Date.now()}`;
    const newEntry: LocalJournalEntry = {
      id: newId,
      title: title.trim(),
      body: body.trim(),
      visibility,
      authorId: me.id,
      authorName: me.display_name,
      date: new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
    };

    const next = [newEntry, ...entries];
    setEntries(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    setTitle('');
    setBody('');

    if (hasRemoteConv && supabase && UUID_RE.test(me.id)) {
      try {
        await supabase.from('journal_entries').insert({
          id: newId,
          conversation_id: conversationId,
          author_id: me.id,
          title: newEntry.title,
          body: newEntry.body,
          visibility: newEntry.visibility === 'private' ? 'private' : 'shared',
          entry_date: new Date().toISOString().slice(0, 10),
        });
      } catch (err) {
        console.warn('Failed to insert journal entry into Supabase:', err);
      }
    }
  }

  async function deleteEntry(id: string) {
    const next = entries.filter((x) => x.id !== id);
    setEntries(next);
    localStorage.setItem(STORAGE, JSON.stringify(next));

    if (supabase) {
      try {
        await supabase.from('journal_entries').delete().eq('id', id);
      } catch (err) {
        console.warn('Failed to delete journal entry from Supabase:', err);
      }
    }
  }

  const visibleEntries = entries.filter(
    (e) => e.visibility === 'shared' || e.visibility === 'midnight' || e.authorId === me.id
  );

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Journal</span>}
        subtitle={`Letters for ${partner.display_name}`}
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
      <Card variant="glow" className="space-y-3 text-left">
        <form onSubmit={addEntry} className="space-y-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. A thought before sleep)..."
            className="w-full min-h-[44px] rounded-[12px] surface-sunken px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] font-serif-love"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Write something genuine..."
            className="w-full rounded-[12px] surface-sunken px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)] resize-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] leading-relaxed font-serif-love"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setVisibility('shared')}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                  visibility === 'shared'
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-primary)] font-semibold'
                    : 'surface-card text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" /> Shared
              </button>
              <button
                type="button"
                onClick={() => setVisibility('midnight')}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                  visibility === 'midnight'
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/40 font-semibold'
                    : 'surface-card text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" /> Midnight Letter
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`min-h-[44px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                  visibility === 'private'
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--border-strong)] font-semibold'
                    : 'surface-card text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" /> Private
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="rounded-[12px] flex items-center gap-1.5 text-xs"
            >
              <Plus className="h-4 w-4" /> Save Entry
            </Button>
          </div>

          {visibility === 'midnight' && (
            <p className="text-xs text-amber-300 surface-sunken p-3 rounded-[12px] flex items-center gap-2">
              <Moon className="h-4 w-4 shrink-0" />
              <span><strong>Midnight Letter:</strong> Written quietly without buzzing their phone right away.</span>
            </p>
          )}
        </form>
      </Card>

      <div className="space-y-3">
        {hasRemoteConv && loading && visibleEntries.length === 0 ? (
          <ListSkeleton variant="cards" count={3} />
        ) : visibleEntries.length === 0 ? (
          <EmptyState
            icon="💌"
            title={COPY.journal.emptyTitle}
            description={COPY.journal.emptyDesc}
          />
        ) : (
          visibleEntries.map((entry) => {
            const isMidnight = entry.visibility === 'midnight';
            return (
              <Card
                key={entry.id}
                variant={isMidnight ? 'glow' : 'glass'}
                className={`space-y-2 text-left transition-all ${
                  isMidnight ? 'border-amber-400/35' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isMidnight ? (
                      <span className="h-7 w-7 rounded-[12px] bg-amber-400/15 flex items-center justify-center shrink-0">
                        <Moon className="h-4 w-4 text-amber-400" />
                      </span>
                    ) : (
                      <Heart className="h-4 w-4 text-[var(--accent-primary)] fill-[var(--accent-primary)] shrink-0" />
                    )}
                    <span className="text-base font-semibold text-[var(--text-primary)] font-serif-love truncate">
                      {entry.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full surface-sunken text-[var(--text-muted)]">
                      {entry.visibility}
                    </span>
                    {entry.authorId === me.id && (
                      <button
                        type="button"
                        onClick={() => deleteEntry(entry.id)}
                        aria-label="Delete entry"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed font-serif-love">
                  {entry.body}
                </p>

                <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--text-muted)]">
                  <span>By {entry.authorName || (entry.authorId === me.id ? me.display_name : partner.display_name)}</span>
                  <span className="tabular-nums">{entry.date}</span>
                </div>
              </Card>
            );
          })
        )}
      </div>
      </div>
    </div>
  );
}
