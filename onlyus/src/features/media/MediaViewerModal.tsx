import { AnimatePresence, motion } from 'framer-motion';
import { BookmarkPlus, ChevronLeft, ChevronRight, Download, Heart, ImageOff, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import RealEmoji from '@/components/RealEmoji';
import { downloadMediaToDevice, getSignedMediaUrl } from '@/services/mediaStorage';
import { useAppStore } from '@/stores/useAppStore';

const VIEWER_REACTIONS = ['❤️', '🔥', '🥹', '💘'];

export default function MediaViewerModal() {
  const {
    viewerMessageId,
    messages,
    closeMediaViewer,
    openMediaViewer,
    patchMessageMedia,
    toggleReaction,
    deleteMessage,
    addMemory,
    pushNotification,
  } = useAppStore();

  const [zoom, setZoom] = useState(1);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const attemptedRefreshRef = useRef<Map<string, number>>(new Map());

  const mediaMessages = useMemo(
    () => messages.filter((m) => !m.deleted_at && m.media && (m.kind === 'image' || m.kind === 'video')),
    [messages]
  );

  const currentIdx = mediaMessages.findIndex((m) => m.id === viewerMessageId);
  const current = currentIdx >= 0 ? mediaMessages[currentIdx] : null;

  const goPrev = useCallback(() => {
    if (currentIdx > 0) {
      setZoom(1);
      openMediaViewer(mediaMessages[currentIdx - 1].id);
    }
  }, [currentIdx, mediaMessages, openMediaViewer]);

  const goNext = useCallback(() => {
    if (currentIdx >= 0 && currentIdx < mediaMessages.length - 1) {
      setZoom(1);
      openMediaViewer(mediaMessages[currentIdx + 1].id);
    }
  }, [currentIdx, mediaMessages, openMediaViewer]);

  useEffect(() => {
    if (!viewerMessageId || !current) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closeMediaViewer();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(2.5, Number((z + 0.4).toFixed(1))));
      else if (e.key === '-') setZoom((z) => Math.max(1, Number((z - 0.4).toFixed(1))));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerMessageId, current, closeMediaViewer, goPrev, goNext]);

  if (!viewerMessageId || !current || !current.media) return null;

  function handleSaveToPhone() {
    if (!current?.media) return;
    const ext = current.kind === 'video' ? 'mp4' : 'jpg';
    void downloadMediaToDevice(
      current.media.url,
      `ONLYUS-${current.id.slice(0, 8)}.${ext}`,
      current.media.storage_path
    ).then((ok) => {
      pushNotification(
        'photo',
        ok ? 'Saved to device' : 'Could not download',
        ok ? 'Downloaded to your device.' : 'Please try again when online.'
      );
    });
  }

  function handleSaveToGallery() {
    if (!current?.media) return;
    addMemory({
      title: current.media.caption || 'Saved Chat Moment',
      date: current.created_at.slice(0, 10),
      note: current.body || 'Saved from your private chat',
      image_url: current.media.url,
      storage_path: current.media.storage_path ?? null,
      favorite: true,
    });
    pushNotification('photo', 'Saved to Memories', 'Added to your shared memories gallery.');
  }

  function handleDelete() {
    if (!current) return;
    if (current.media?.isObjectUrl) {
      URL.revokeObjectURL(current.media.url);
    }
    deleteMessage(current.id);
    closeMediaViewer();
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 z-10 border-b border-white/10">
          <button
            type="button"
            onClick={closeMediaViewer}
            aria-label="Close viewer"
            className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="text-center">
            <div className="text-xs font-medium text-white/85 tabular-nums">
              {currentIdx + 1} / {mediaMessages.length}
            </div>
            <div className="text-[10px] text-white/50">
              {new Date(current.created_at).toLocaleDateString([], {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          </div>

          <div className="flex gap-2">
            {current.kind === 'image' && (
              <button
                type="button"
                onClick={() => setZoom((z) => (z === 1 ? 1.8 : 1))}
                aria-label="Toggle zoom"
                className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                {zoom > 1 ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveToPhone}
              aria-label="Save to phone"
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleSaveToGallery}
              aria-label="Save to gallery"
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-rose-300 flex items-center justify-center transition-colors"
            >
              <BookmarkPlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Delete media"
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-rose-500/30 text-rose-400 flex items-center justify-center transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Media Canvas */}
        <div
          onWheel={(e) => {
            if (current.kind !== 'image') return;
            const delta = e.deltaY < 0 ? 0.2 : -0.2;
            setZoom((z) => Math.max(1, Math.min(2.5, Number((z + delta).toFixed(2)))));
          }}
          className="relative flex-1 flex items-center justify-center overflow-hidden px-4"
        >
          {currentIdx > 0 && (
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous media"
              className="absolute left-3 z-10 h-11 w-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          {current.kind === 'image' ? (
            brokenIds[current.id] ? (
              <div className="flex flex-col items-center gap-2 text-white/70 text-sm">
                <ImageOff className="h-8 w-8" />
                <span>Photo unavailable offline or removed</span>
              </div>
            ) : (
              <motion.img
                key={current.id}
                src={current.media.url}
                alt={current.media.caption || 'Media'}
                animate={{ scale: zoom }}
                onDoubleClick={() => setZoom((z) => (z === 1 ? 1.8 : 1))}
                onError={() => {
                  const lastTry = attemptedRefreshRef.current.get(current.id) ?? 0;
                  if (current.media?.storage_path && Date.now() - lastTry > 20_000) {
                    attemptedRefreshRef.current.set(current.id, Date.now());
                    void getSignedMediaUrl(current.media.storage_path, true).then((fresh) => {
                      if (fresh) {
                        setBrokenIds((prev) => ({ ...prev, [current.id]: false }));
                        patchMessageMedia(current.id, { url: fresh, isObjectUrl: false });
                      } else {
                        setBrokenIds((prev) => ({ ...prev, [current.id]: true }));
                      }
                    });
                  } else {
                    setBrokenIds((prev) => ({ ...prev, [current.id]: true }));
                  }
                }}
                className="max-h-[74vh] max-w-full rounded-2xl object-contain cursor-zoom-in select-none"
              />
            )
          ) : (
            <video
              key={current.id}
              src={current.media.url}
              controls
              autoPlay
              onError={() => {
                const lastTry = attemptedRefreshRef.current.get(current.id) ?? 0;
                if (current.media?.storage_path && Date.now() - lastTry > 20_000) {
                  attemptedRefreshRef.current.set(current.id, Date.now());
                  void getSignedMediaUrl(current.media.storage_path, true).then((fresh) => {
                    if (fresh) patchMessageMedia(current.id, { url: fresh, isObjectUrl: false });
                  });
                }
              }}
              className="max-h-[74vh] max-w-full rounded-2xl"
            />
          )}

          {currentIdx < mediaMessages.length - 1 && (
            <button
              type="button"
              onClick={goNext}
              aria-label="Next media"
              className="absolute right-3 z-10 h-11 w-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center transition-colors"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Caption & Reactions */}
        <div className="p-4 bg-black/75 border-t border-white/10 space-y-2.5">
          {(current.media.caption || current.body) && (
            <p className="text-sm text-center text-white/90">{current.media.caption || current.body}</p>
          )}
          <div className="flex items-center justify-center gap-2">
            {VIEWER_REACTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => toggleReaction(current.id, em)}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
              >
                <RealEmoji emoji={em} size={18} />
              </button>
            ))}
            <span className="text-xs text-white/60 flex items-center gap-1 ml-2 tabular-nums">
              <Heart className="h-3.5 w-3.5 text-rose-400" /> {current.reactions.length}
            </span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
