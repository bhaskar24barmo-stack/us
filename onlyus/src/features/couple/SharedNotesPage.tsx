import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Pin,
  Plus,
  Search,
  Trash2,
  StickyNote,
} from 'lucide-react';
import { ListSkeleton, ListStateBanner } from '@/components/ListStateGuard';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Sheet } from '@/design-system/Sheet';
import { COPY } from '@/copy';
import { supabase } from '@/lib/supabase';
import { UUID_RE } from '@/services/connectionEngine';
import { useAppStore } from '@/stores/useAppStore';

interface SharedNote {
  id: string;
  title: string;
  content: string;
  color: 'rose' | 'purple' | 'amber' | 'emerald' | 'sky';
  isPinned: boolean;
  updated_at: string;
}

const STORAGE_KEY = 'onlyus.notes.v1';

const INITIAL_NOTES: SharedNote[] = [
  {
    id: 'n1',
    title: 'Things I love about you 💖',
    content: '1. The way your eyes crinkle when you laugh\n2. How you always save the last bite for me\n3. Our late night talks about everything and nothing',
    color: 'rose',
    isPinned: true,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'n2',
    title: 'Weekend Grocery & Snack Run 🍿',
    content: '• Matcha ice cream\n• Strawberries\n• Salted caramel popcorn\n• Sparkly peach water',
    color: 'amber',
    isPinned: false,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'n3',
    title: 'Gift Ideas for Our Anniversary 🎁',
    content: 'Custom engraved promise ring or that cozy vintage sweater they wanted!',
    color: 'purple',
    isPinned: false,
    updated_at: new Date().toISOString(),
  },
];

const COLOR_MAP = {
  rose: 'border-rose-500/35 bg-rose-500/10 text-[var(--text-primary)]',
  purple: 'border-slate-500/35 bg-slate-500/10 text-[var(--text-primary)]',
  amber: 'border-amber-500/35 bg-amber-500/10 text-[var(--text-primary)]',
  emerald: 'border-emerald-500/35 bg-emerald-500/10 text-[var(--text-primary)]',
  sky: 'border-sky-500/35 bg-sky-500/10 text-[var(--text-primary)]',
};

export default function SharedNotesPage() {
  const navigate = useNavigate();
  const { profiles, currentUserRole, conversationId, pairCode } = useAppStore();
  const me = profiles[currentUserRole ?? 'me'];
  const partnerName = profiles[currentUserRole === 'me' ? 'partner' : 'me'].display_name;
  const hasRemoteConv = Boolean(supabase && UUID_RE.test(conversationId));

  const [notes, setNotes] = useState<SharedNote[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : INITIAL_NOTES;
    } catch {
      return INITIAL_NOTES;
    }
  });
  const [loading, setLoading] = useState(() => hasRemoteConv);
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
          .from('shared_notes')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('updated_at', { ascending: false });

        if (!mounted) return;
        if (error) {
          setSyncError(COPY.errors.syncLoad);
          setLoading(false);
          return;
        }
        if (data) {
          const mapped: SharedNote[] = data.map((d: {
            id: string;
            title: string;
            body: string;
            pinned: boolean;
            color?: string;
            updated_at: string;
          }) => ({
            id: d.id,
            title: d.title,
            content: d.body,
            color: (['rose', 'purple', 'amber', 'emerald', 'sky'].includes(d.color || '')
              ? d.color
              : 'rose') as SharedNote['color'],
            isPinned: Boolean(d.pinned),
            updated_at: d.updated_at,
          }));
          setNotes(mapped);
          setSyncError(null);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
        }
      } catch (err) {
        console.warn('Failed to fetch remote shared notes:', err);
        if (mounted) setSyncError(COPY.errors.syncLoad);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void fetchRemote();

    const ch = supabase
      .channel(`realtime-notes-${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_notes', filter: `conversation_id=eq.${conversationId}` },
        () => {
          void fetchRemote();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      if (supabase) void supabase.removeChannel(ch);
    };
  }, [conversationId, retryTick]);

  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<SharedNote | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [color, setColor] = useState<SharedNote['color']>('rose');
  const [isPinned, setIsPinned] = useState(false);

  const saveNotes = (newNotes: SharedNote[]) => {
    setNotes(newNotes);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newNotes));
    } catch (err) {
      console.warn('Could not save notes:', err);
    }
  };

  const handleOpenAdd = (note?: SharedNote) => {
    if (note) {
      setEditingNote(note);
      setTitle(note.title);
      setContent(note.content);
      setColor(note.color);
      setIsPinned(note.isPinned);
    } else {
      setEditingNote(null);
      setTitle('');
      setContent('');
      setColor('rose');
      setIsPinned(false);
    }
    setIsAddOpen(true);
  };

  const handleSaveNote = async () => {
    if (!title.trim() && !content.trim()) return;
    const now = new Date().toISOString();
    const resolvedTitle = title.trim() || 'Untitled Note';
    const resolvedContent = content.trim();

    if (editingNote) {
      const updated = notes.map((n) =>
        n.id === editingNote.id
          ? {
              ...n,
              title: resolvedTitle,
              content: resolvedContent,
              color,
              isPinned,
              updated_at: now,
            }
          : n
      );
      saveNotes(updated);
      setIsAddOpen(false);
      if (hasRemoteConv && supabase && UUID_RE.test(editingNote.id)) {
        await supabase
          .from('shared_notes')
          .update({
            title: resolvedTitle,
            body: resolvedContent,
            color,
            pinned: isPinned,
            updated_at: now,
          })
          .eq('id', editingNote.id);
      }
    } else {
      const newId =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `note-${Date.now()}`;
      const newNote: SharedNote = {
        id: newId,
        title: resolvedTitle,
        content: resolvedContent,
        color,
        isPinned,
        updated_at: now,
      };
      saveNotes([newNote, ...notes]);
      setIsAddOpen(false);
      if (hasRemoteConv && supabase && UUID_RE.test(me.id)) {
        await supabase.from('shared_notes').insert({
          id: newId,
          conversation_id: conversationId,
          author_id: me.id,
          title: resolvedTitle,
          body: resolvedContent,
          color,
          pinned: isPinned,
        });
      }
    }
  };

  const togglePin = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = notes.find((n) => n.id === id);
    const nextPinned = !target?.isPinned;
    const updated = notes.map((n) => (n.id === id ? { ...n, isPinned: nextPinned } : n));
    saveNotes(updated);
    if (hasRemoteConv && supabase && UUID_RE.test(id)) {
      await supabase.from('shared_notes').update({ pinned: nextPinned }).eq('id', id);
    }
  };

  const deleteNote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    saveNotes(notes.filter((n) => n.id !== id));
    if (hasRemoteConv && supabase && UUID_RE.test(id)) {
      await supabase.from('shared_notes').delete().eq('id', id);
    }
  };

  const filteredNotes = notes
    .filter((n) => {
      const q = search.toLowerCase();
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Shared Notes</span>}
        subtitle={`Ideas & lists with ${partnerName}`}
        onBack={() => navigate('/us')}
        right={
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleOpenAdd()}
            className="px-3.5 text-xs"
          >
            <Plus className="h-4 w-4" /> New Note
          </Button>
        }
      />

      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-4 space-y-4">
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

        {/* Search Input */}
        <div className="flex items-center gap-2 rounded-[12px] surface-card px-3.5 min-h-[44px]">
          <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            placeholder="Search notes and lists..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none border-0"
          />
        </div>

        {/* Notes Grid */}
        {hasRemoteConv && loading && notes.length === 0 ? (
          <ListSkeleton variant="cards" count={3} />
        ) : filteredNotes.length === 0 ? (
          <EmptyState
            icon={<StickyNote className="h-5 w-5" />}
            title="No notes found"
            description="Start a shared grocery list, travel itinerary, or secret love note."
            actionLabel="Create First Note"
            onAction={() => handleOpenAdd()}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredNotes.map((note) => (
              <Card
                key={note.id}
                interactive
                onClick={() => handleOpenAdd(note)}
                className={`p-4 border cursor-pointer flex flex-col justify-between space-y-3 ${
                  COLOR_MAP[note.color]
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-sm text-[var(--text-primary)] line-clamp-1">
                      {note.title}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => togglePin(note.id, e)}
                        aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[10px] transition-colors ${
                          note.isPinned
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pin className={`h-4 w-4 ${note.isPinned ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => deleteNote(note.id, e)}
                        aria-label="Delete note"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-danger)] transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap line-clamp-4 leading-relaxed mt-1">
                  {note.content}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <span>
                  {new Date(note.updated_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
                {note.isPinned && <span className="font-semibold text-[var(--accent-primary)]">Pinned</span>}
              </div>
            </Card>
          ))}
        </div>
      )}

        {/* Add / Edit Sheet */}
        <Sheet
          open={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          title={editingNote ? 'Edit Note' : 'New Shared Note'}
        >
          <div className="space-y-4 pt-2 text-left">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">Title</label>
              <input
                type="text"
                placeholder="Note title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">Color Style</label>
              <div className="flex items-center gap-2">
                {(['rose', 'purple', 'amber', 'emerald', 'sky'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Color ${c}`}
                    className={`h-9 w-9 rounded-full border-2 transition-transform ${
                      color === c ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent opacity-70'
                    } ${
                      c === 'rose'
                        ? 'bg-rose-500'
                        : c === 'purple'
                        ? 'bg-slate-600'
                        : c === 'amber'
                        ? 'bg-amber-500'
                        : c === 'emerald'
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1.5">Content</label>
              <textarea
                placeholder="Write your love list, groceries, or thoughts..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={6}
                className="w-full p-3.5 rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)] resize-none leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Pin to top of list</span>
              <button
                type="button"
                onClick={() => setIsPinned(!isPinned)}
                className={`min-h-[44px] px-3.5 rounded-[12px] border flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  isPinned
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] surface-sunken text-[var(--text-muted)]'
                }`}
              >
                <Pin className={`h-3.5 w-3.5 ${isPinned ? 'fill-current text-[var(--accent-primary)]' : ''}`} />
                {isPinned ? 'Pinned' : 'Not Pinned'}
              </button>
            </div>

            <Button
              variant="primary"
              onClick={handleSaveNote}
              disabled={!title.trim() && !content.trim()}
              className="w-full mt-2"
            >
              <StickyNote className="h-4 w-4" /> Save Note
            </Button>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
