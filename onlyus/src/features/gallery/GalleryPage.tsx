import { motion } from 'framer-motion';
import { Camera, ImagePlus, Play, Search, Sparkles, Star, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/design-system/Card';
import { EmptyState } from '@/design-system/EmptyState';
import { COPY } from '@/copy';
import { compressImage } from '@/features/media/compressor';
import { useAppStore } from '@/stores/useAppStore';

export default function GalleryPage() {
  const navigate = useNavigate();
  const {
    messages,
    world,
    addMemory,
    toggleFavoriteMemory,
    updateWorld,
    openMediaViewer,
  } = useAppStore();

  const [filter, setFilter] = useState<'all' | 'photos' | 'videos' | 'favorites'>('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Combine saved gallery memories + all photos/videos shared in Chat
  const chatMediaItems = useMemo(
    () =>
      messages
        .filter((m) => !m.deleted_at && m.media && (m.kind === 'image' || m.kind === 'video'))
        .map((m) => ({
          id: `chat-${m.id}`,
          messageId: m.id,
          source: 'chat' as const,
          type: m.media!.type,
          url: m.media!.url,
          title: m.media!.caption || m.body || (m.kind === 'video' ? 'Video Snap' : 'Photo Snap'),
          date: m.created_at.slice(0, 10),
          favorite: m.reactions.length > 0,
        })),
    [messages]
  );

  const savedItems = useMemo(
    () =>
      world.memories.map((m) => ({
        id: m.id,
        messageId: null as string | null,
        source: 'saved' as const,
        type: 'image' as const,
        url: m.image_url,
        title: m.title,
        date: m.date,
        favorite: m.favorite,
      })),
    [world.memories]
  );

  const allItems = useMemo(() => {
    const merged = [...savedItems, ...chatMediaItems].sort((a, b) => b.date.localeCompare(a.date));
    return merged.filter((item) => {
      if (filter === 'photos' && item.type !== 'image') return false;
      if (filter === 'videos' && item.type !== 'video') return false;
      if (filter === 'favorites' && !item.favorite) return false;
      if (!query.trim()) return true;
      return item.title.toLowerCase().includes(query.toLowerCase());
    });
  }, [savedItems, chatMediaItems, filter, query]);

  // Photo of the day (first favorited or first recent image)
  const photoOfTheDay = useMemo(() => {
    return allItems.find((item) => item.type === 'image' && item.favorite) || allItems.find((item) => item.type === 'image') || null;
  }, [allItems]);

  // On This Day throwback memory
  const onThisDayItem = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const day = today.getDate();
    return (
      allItems.find((item) => {
        if (!item.date || item.date === todayStr) return false;
        const itemDate = new Date(item.date);
        return itemDate.getDate() === day;
      }) || (allItems.length > 2 ? allItems[allItems.length - 1] : null)
    );
  }, [allItems]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const existing = groups.get(item.date) ?? [];
      existing.push(item);
      groups.set(item.date, existing);
    }
    return Array.from(groups.entries());
  }, [allItems]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImage(file, 2048, 0.82);
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (!url) return;
        addMemory({
          title: file.name.replace(/\.[^.]+$/, '') || 'Saved Photo',
          date: new Date().toISOString().slice(0, 10),
          note: 'Added to Private Gallery',
          image_url: url,
          favorite: false,
        });
      };
      reader.readAsDataURL(compressed.blob);
    } catch {
      // Fallback if image decode fails
    }
  }

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10 no-scrollbar">
      <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-serif-love text-[var(--text-primary)] leading-none">
            {COPY.memories.title}
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">{COPY.memories.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/camera')}
            aria-label="Open Camera"
            className="min-h-[42px] min-w-[42px] h-10 w-10 rounded-xl surface-card flex items-center justify-center text-[var(--accent-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <Camera className="h-4 w-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-love-gradient text-xs font-semibold flex items-center gap-1.5 text-white"
          >
            <ImagePlus className="h-4 w-4" /> {COPY.actions.add}
          </button>
        </div>
      </div>

      {/* Spotlight Row (Side-by-side on desktop) */}
      {(onThisDayItem || photoOfTheDay) && !query && filter === 'all' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {onThisDayItem && (
            <Card
              interactive
              onClick={() => {
                if (onThisDayItem.messageId) openMediaViewer(onThisDayItem.messageId);
              }}
              className="p-3.5 flex items-center gap-3.5 cursor-pointer"
            >
              <div className="h-16 w-16 rounded-xl overflow-hidden shrink-0 border border-[var(--border-subtle)]">
                {onThisDayItem.type === 'video' ? (
                  <video src={onThisDayItem.url} className="h-full w-full object-cover" />
                ) : (
                  <img src={onThisDayItem.url} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)] flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> On This Day
                </div>
                <div className="text-sm font-semibold text-[var(--text-primary)] truncate mt-0.5">{onThisDayItem.title}</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {new Date(onThisDayItem.date).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
              </div>
              <span className="text-xs text-[var(--accent-primary)] font-semibold shrink-0">Relive</span>
            </Card>
          )}

          {photoOfTheDay && (
            <Card
              className="relative overflow-hidden cursor-pointer p-0 group min-h-[112px]"
              onClick={() => {
                if (photoOfTheDay.messageId) openMediaViewer(photoOfTheDay.messageId);
              }}
            >
              <div className="h-40 md:h-full w-full relative">
                <img src={photoOfTheDay.url} alt={photoOfTheDay.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-between p-3.5">
                  <span className="self-start px-2.5 py-0.5 rounded-full bg-rose-500/85 text-white text-[10px] font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3" /> {COPY.memories.photoOfTheDay}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white truncate">{photoOfTheDay.title}</h3>
                    <p className="text-[11px] text-white/75">
                      {new Date(photoOfTheDay.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 rounded-2xl glass px-3.5 py-2.5 border border-white/10">
          <Search className="h-4 w-4 text-white/50 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your gallery…"
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-white/40 text-white"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {([
            { id: 'all', label: 'All' },
            { id: 'photos', label: 'Photos' },
            { id: 'videos', label: 'Videos' },
            { id: 'favorites', label: 'Favorites' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === t.id ? 'bg-love-gradient text-white shadow-glow-pink' : 'glass text-white/65 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {allItems.length === 0 ? (
        <EmptyState
          icon="📸"
          title={COPY.memories.emptyTitle}
          description={COPY.memories.emptyDesc}
          actionLabel={COPY.memories.uploadPrompt}
          onAction={() => fileRef.current?.click()}
        />
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, items]) => (
            <div key={date} className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
                {new Date(date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {items.map((item) => (
                  <motion.div
                    key={item.id}
                    whileHover={{ scale: 1.01 }}
                    className="relative rounded-2xl overflow-hidden glass border border-white/10 aspect-square group cursor-pointer"
                    onClick={() => {
                      if (item.messageId) openMediaViewer(item.messageId);
                    }}
                  >
                    {item.type === 'video' ? (
                      <div className="relative h-full w-full bg-black">
                        <video src={item.url} className="h-full w-full object-cover" muted />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                          <Play className="h-8 w-8 text-white fill-white/80" />
                        </span>
                      </div>
                    ) : (
                      <img src={item.url} alt={item.title} className="h-full w-full object-cover" />
                    )}

                    {item.source === 'saved' && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteMemory(item.id);
                          }}
                          aria-label="Favorite"
                          className="min-h-[32px] min-w-[32px] absolute top-2 right-2 h-8 w-8 rounded-full bg-black/55 flex items-center justify-center backdrop-blur-md"
                        >
                          <Star
                            className={`h-4 w-4 ${item.favorite ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirmDeleteId === item.id) {
                              updateWorld({ memories: world.memories.filter((m) => m.id !== item.id) });
                              setConfirmDeleteId(null);
                            } else {
                              setConfirmDeleteId(item.id);
                            }
                          }}
                          aria-label="Delete"
                          className="min-h-[32px] absolute top-2 left-2 px-2.5 h-8 rounded-full bg-black/55 text-[10px] text-white/85 flex items-center gap-1 backdrop-blur-md"
                        >
                          {confirmDeleteId === item.id ? 'Confirm?' : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </>
                    )}

                    <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                      <div className="text-[11px] font-medium text-white truncate">{item.title}</div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
