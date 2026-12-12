import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ChevronRight, Download, ImagePlus, Loader2, Play, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListStateBanner } from '@/components/ListStateGuard';
import { Card } from '@/design-system/Card';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { COPY } from '@/copy';
import { compressImage } from '@/features/media/compressor';
import { deleteSharedMemoryRemote } from '@/services/chatSync';
import { UUID_RE } from '@/services/connectionEngine';
import {
  downloadMediaToDevice,
  getSignedMediaUrl,
  normalizeMediaMime,
  uploadPrivateMedia,
  validateMediaFileAsync,
} from '@/services/mediaStorage';
import { useAppStore } from '@/stores/useAppStore';

export default function GalleryPage() {
  const navigate = useNavigate();
  const {
    messages,
    world,
    conversationId,
    currentUserRole,
    profiles,
    addMemory,
    toggleFavoriteMemory,
    updateWorld,
    openMediaViewer,
    pushNotification,
  } = useAppStore();
  const me = profiles[currentUserRole ?? 'me'];

  const [filter, setFilter] = useState<'all' | 'photos' | 'videos' | 'favorites'>('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [refreshedUrls, setRefreshedUrls] = useState<Record<string, string>>({});
  const [failedTileIds, setFailedTileIds] = useState<Record<string, boolean>>({});
  const attemptedRefreshRef = useRef<Map<string, number>>(new Map());
  const [previewSavedItem, setPreviewSavedItem] = useState<{
    id: string;
    url: string;
    storagePath?: string;
    title: string;
    date: string;
    favorite: boolean;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const chatMediaItems = useMemo(
    () =>
      messages
        .filter((m) => !m.deleted_at && m.media && (m.kind === 'image' || m.kind === 'video'))
        .map((m) => ({
          id: `chat-${m.id}`,
          messageId: m.id,
          source: 'chat' as const,
          type: m.media!.type,
          url: refreshedUrls[m.id] || m.media!.url,
          storagePath: m.media!.storage_path,
          title: m.media!.caption || m.body || (m.kind === 'video' ? 'Video Snap' : 'Photo Snap'),
          date: m.created_at.slice(0, 10),
          favorite: m.reactions.length > 0,
        })),
    [messages, refreshedUrls]
  );

  const savedItems = useMemo(
    () =>
      world.memories.map((m) => ({
        id: m.id,
        messageId: null as string | null,
        source: 'saved' as const,
        type: 'image' as const,
        url: refreshedUrls[m.id] || m.image_url,
        storagePath: m.storage_path ?? undefined,
        title: m.title,
        date: m.date,
        favorite: m.favorite,
      })),
    [world.memories, refreshedUrls]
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

  const onThisDayItem = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const day = today.getDate();
    return (
      allItems.find((item) => {
        if (!item.date || item.date === todayStr) return false;
        const itemDate = new Date(item.date);
        return itemDate.getDate() === day;
      }) || (allItems.length > 0 ? allItems[allItems.length - 1] : null)
    );
  }, [allItems]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const monthKey = item.date.slice(0, 7);
      const existing = groups.get(monthKey) ?? [];
      existing.push(item);
      groups.set(monthKey, existing);
    }
    return Array.from(groups.entries());
  }, [allItems]);

  function handleSignedUrlRefresh(key: string, storagePath?: string, alsoUpdatePreviewId?: string) {
    const lastTry = attemptedRefreshRef.current.get(key) ?? 0;
    if (!storagePath || Date.now() - lastTry < 20_000) {
      setFailedTileIds((prev) => ({ ...prev, [key]: true }));
      return;
    }
    attemptedRefreshRef.current.set(key, Date.now());
    void getSignedMediaUrl(storagePath, true).then((fresh) => {
      if (fresh) {
        setFailedTileIds((prev) => ({ ...prev, [key]: false }));
        setRefreshedUrls((prev) => ({ ...prev, [key]: fresh }));
        if (alsoUpdatePreviewId) {
          setPreviewSavedItem((prev) => (prev && prev.id === alsoUpdatePreviewId ? { ...prev, url: fresh } : prev));
        }
      } else {
        setFailedTileIds((prev) => ({ ...prev, [key]: true }));
      }
    });
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    const check = await validateMediaFileAsync(file);
    if (!check.ok || !check.mimeType.startsWith('image/')) {
      setUploadError(check.ok ? 'Please choose a photo file for Memories.' : check.error);
      return;
    }
    setUploading(true);
    try {
      let uploadBlob: Blob = file;
      let mimeOverride: string | undefined = check.mimeType;
      const normalized = normalizeMediaMime(check.mimeType, file.name);
      if (normalized !== 'image/gif') {
        try {
          const compressed = await compressImage(file, 2048, 0.82);
          uploadBlob = compressed.blob;
          mimeOverride = compressed.mimeType;
        } catch {
          // Fallback to raw file if browser cannot pre-compress (e.g. HEIC)
        }
      }

      const title = file.name.replace(/\.[^.]+$/, '') || 'Saved Photo';
      const today = new Date().toISOString().slice(0, 10);

      if (UUID_RE.test(conversationId)) {
        const res = await uploadPrivateMedia({
          conversationId,
          ownerId: me.id,
          file: uploadBlob,
          mimeOverride,
        });
        if ('error' in res) {
          setUploadError(res.error);
          return;
        }
        addMemory({
          title,
          date: today,
          note: 'Added to Memories',
          image_url: res.signedUrl,
          storage_path: res.storagePath,
          favorite: false,
        });
        pushNotification('photo', 'Added to Memories', 'Your photo is now synced in your shared gallery.');
        return;
      }

      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(uploadBlob);
      });
      if (!dataUrl) {
        setUploadError(COPY.errors.upload);
        return;
      }
      addMemory({
        title,
        date: today,
        note: 'Added to Memories',
        image_url: dataUrl,
        favorite: false,
      });
    } catch {
      setUploadError(COPY.errors.upload);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.memories.title}</span>}
        right={
          <>
            <button
              type="button"
              onClick={() => navigate('/camera')}
              aria-label="Open Camera"
              className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--accent-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Camera className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-[12px] bg-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 text-white hover:brightness-110 transition-all disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{' '}
              {uploading ? 'Saving...' : COPY.actions.add}
            </button>
          </>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <ListStateBanner
          error={uploadError}
          onRetry={() => {
            setUploadError(null);
            fileRef.current?.click();
          }}
        />

        {/* Single Hero Strip: On This Day */}
        {onThisDayItem && !query && filter === 'all' && (
          <Card
            interactive
            onClick={() => {
              if (onThisDayItem.messageId) {
                openMediaViewer(onThisDayItem.messageId);
              } else {
                setPreviewSavedItem({
                  id: onThisDayItem.id,
                  url: onThisDayItem.url,
                  storagePath: onThisDayItem.storagePath,
                  title: onThisDayItem.title,
                  date: onThisDayItem.date,
                  favorite: onThisDayItem.favorite,
                });
              }
            }}
            className="min-h-[112px] flex items-center gap-4 cursor-pointer text-left"
          >
            <div className="h-20 w-20 rounded-[12px] overflow-hidden shrink-0 border border-[var(--border-subtle)] bg-black/20">
              {onThisDayItem.type === 'video' ? (
                <video
                  src={onThisDayItem.url}
                  onError={() => handleSignedUrlRefresh(onThisDayItem.messageId || onThisDayItem.id, onThisDayItem.storagePath)}
                  className="h-full w-full object-cover"
                  muted
                />
              ) : (
                <img
                  src={onThisDayItem.url}
                  alt=""
                  onError={() => handleSignedUrlRefresh(onThisDayItem.messageId || onThisDayItem.id, onThisDayItem.storagePath)}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-[var(--accent-primary)] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" /> On This Day
              </div>
              <div className="font-serif-love text-xl text-[var(--text-primary)] truncate mt-0.5">
                {onThisDayItem.title}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {new Date(onThisDayItem.date).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </Card>
        )}

        {/* Search & Filter Chips */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-[12px] surface-card px-3.5 min-h-[44px]">
            <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memories..."
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)] text-[var(--text-primary)] border-0"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {([
              { id: 'all', label: 'All' },
              { id: 'photos', label: 'Photos' },
              { id: 'videos', label: 'Videos' },
              { id: 'favorites', label: 'Favorites' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`shrink-0 min-h-[44px] px-4 rounded-full text-xs font-medium transition-colors border ${
                  filter === tab.id
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                    : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column 4dp Gap Square Grid (Mobile), 4-5 Cols Desktop */}
        {allItems.length === 0 ? (
          <div className="max-w-md mx-auto">
            <EmptyState
              icon="📸"
              title={COPY.memories.emptyTitle}
              description={COPY.memories.emptyDesc}
              actionLabel={COPY.memories.uploadPrompt}
              onAction={() => fileRef.current?.click()}
            />
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByDate.map(([monthKey, items]) => (
              <div key={monthKey} className="space-y-2 text-left">
                <div className="font-serif-love text-lg text-[var(--text-primary)] px-0.5">
                  {new Date(`${monthKey}-01`).toLocaleDateString([], { month: 'long', year: 'numeric' })}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-1 md:gap-1.5">
                  {items.map((item) => (
                    <motion.div
                      key={item.id}
                      whileHover={{ scale: 1.01 }}
                      className="relative rounded-[12px] overflow-hidden surface-card aspect-square group cursor-pointer"
                      onClick={() => {
                        if (item.messageId) {
                          openMediaViewer(item.messageId);
                        } else {
                          setPreviewSavedItem({
                            id: item.id,
                            url: item.url,
                            storagePath: item.storagePath,
                            title: item.title,
                            date: item.date,
                            favorite: item.favorite,
                          });
                        }
                      }}
                    >
                      {item.type === 'video' ? (
                        <div className="relative h-full w-full bg-black">
                          <video
                            src={item.url}
                            onError={() => handleSignedUrlRefresh(item.messageId || item.id, item.storagePath)}
                            className="h-full w-full object-cover"
                            muted
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <Play className="h-6 w-6 text-white fill-white/85" />
                          </span>
                        </div>
                      ) : failedTileIds[item.messageId || item.id] ? (
                        <div className="h-full w-full flex flex-col items-center justify-center gap-1 bg-black/20 text-[10px] text-[var(--text-muted)] p-2 text-center">
                          <ImagePlus className="h-5 w-5 opacity-60" />
                          <span className="truncate w-full">{item.title}</span>
                        </div>
                      ) : (
                        <img
                          src={item.url}
                          alt={item.title}
                          onError={() => handleSignedUrlRefresh(item.messageId || item.id, item.storagePath)}
                          className="h-full w-full object-cover"
                        />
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
                            className="min-h-[36px] min-w-[36px] absolute top-1.5 right-1.5 rounded-full bg-black/55 flex items-center justify-center backdrop-blur-sm"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${item.favorite ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirmDeleteId === item.id) {
                                updateWorld({ memories: world.memories.filter((m) => m.id !== item.id) });
                                void deleteSharedMemoryRemote(item.id);
                                setConfirmDeleteId(null);
                              } else {
                                setConfirmDeleteId(item.id);
                              }
                            }}
                            aria-label="Delete"
                            className={`min-h-[36px] min-w-[36px] absolute top-1.5 left-1.5 px-2 rounded-full text-[10px] font-semibold flex items-center justify-center backdrop-blur-sm ${
                              confirmDeleteId === item.id
                                ? 'bg-rose-600 text-white'
                                : 'bg-black/55 text-white/90'
                            }`}
                          >
                            {confirmDeleteId === item.id ? 'Delete?' : <Trash2 className="h-3.5 w-3.5" />}
                          </button>
                        </>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {previewSavedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            onClick={() => setPreviewSavedItem(null)}
          >
            <div className="flex items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{previewSavedItem.title}</div>
                <div className="text-[11px] text-white/60">{previewSavedItem.date}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    toggleFavoriteMemory(previewSavedItem.id);
                    setPreviewSavedItem((prev) => (prev ? { ...prev, favorite: !prev.favorite } : null));
                  }}
                  aria-label="Favorite photo"
                  className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center text-white"
                >
                  <Star
                    className={`h-4 w-4 ${previewSavedItem.favorite ? 'fill-amber-400 text-amber-400' : 'text-white'}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void downloadMediaToDevice(
                      previewSavedItem.url,
                      `ONLYUS-${previewSavedItem.id.slice(0, 8)}.jpg`,
                      previewSavedItem.storagePath
                    ).then((ok) => {
                      pushNotification(
                        'photo',
                        ok ? 'Saved to device' : 'Could not download',
                        ok ? 'Photo saved to your device.' : 'Please try again when online.'
                      );
                    });
                  }}
                  aria-label="Save photo to device"
                  className="h-10 px-3.5 rounded-full bg-[var(--accent-primary)] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="h-4 w-4" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSavedItem(null)}
                  aria-label="Close photo"
                  className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 flex items-center justify-center overflow-hidden my-3" onClick={(e) => e.stopPropagation()}>
              <img
                src={previewSavedItem.url}
                alt={previewSavedItem.title}
                onError={() =>
                  handleSignedUrlRefresh(previewSavedItem.id, previewSavedItem.storagePath, previewSavedItem.id)
                }
                className="max-h-full max-w-full object-contain rounded-xl"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
