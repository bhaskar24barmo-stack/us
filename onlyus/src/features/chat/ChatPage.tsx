import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDown,
  BarChart2,
  Bell,
  BookmarkCheck,
  BookmarkPlus,
  Camera,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Edit3,
  EyeOff,
  Flame,
  Heart,
  HeartPulse,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  PanelRight,
  Phone,
  Pin,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONVERSATION_ID, STICKER_CATALOG } from '@/data/demoData';
import {
  clearPendingMediaBlob,
  detectChatMediaKindAsync,
  getSignedMediaUrl,
  registerPendingMediaBlob,
  uploadPrivateMedia,
} from '@/services/mediaStorage';
import { clearDeliveredChatNotifications, playSoftChime, triggerHeartbeatHaptic } from '@/services/notifications';
import AvatarBubble from '@/components/AvatarBubble';
import LoveStormOverlay from '@/components/LoveStormOverlay';
import RealEmoji from '@/components/RealEmoji';
import SnapPeekingAvatar from '@/components/SnapPeekingAvatar';
import SnapViewModal from '@/components/SnapViewModal';
import VoiceMessagePlayer from '@/features/chat/VoiceMessagePlayer';
import VoiceRecorderBar from '@/features/chat/VoiceRecorderBar';
import { StickerCard } from '@/features/stickers/StickerPicker';
import StickerPicker from '@/features/stickers/StickerPicker';
import { ANIMATED_GIF_CATALOG } from '@/services/gifs';
import { flushOutbox, enqueueOutbox, removeOutboxItem } from '@/features/chat/outbox';
import { generateMessageUuid, sendOutboxMessageToSupabase } from '@/services/chatSync';
import { UUID_RE } from '@/services/connectionEngine';
import { EmptyState } from '@/design-system/EmptyState';
import { COPY } from '@/copy';
import { formatWhatsAppLastSeen, OpenPresenceClient } from '@/services/presence';
import { useAppStore } from '@/stores/useAppStore';
import type { Message } from '@/types/models';

const REACTION_CHOICES = ['❤️', '🔥', '🥹', '😂', '💘', '🫂'];

function renderSafeTextWithLinks(text: string) {
  const parts = text.split(/(https?:\/\/[^\s<]+)/g);
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="underline text-sky-200 hover:text-white break-all"
      >
        {part}
      </a>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'TODAY';
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return 'YESTERDAY';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }).toUpperCase();
}

export default function ChatPage({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const navigate = useNavigate();
  const {
    currentUserRole,
    coupleId,
    pairCode,
    conversationId,
    profiles,
    messages,
    partnerTyping,
    notifications,
    settings,
    sendMessage,
    receiveLiveMessage,
    patchMessageMedia,
    editMessage,
    deleteMessage,
    toggleReaction,
    togglePin,
    toggleSaveInChat,
    markSnapViewed,
    votePoll,
    revealWhisper,
    addMemory,
    markAllRead,
    purgeExpiredMessages,
    sendHeartbeat,
    updateProfile,
    openMediaViewer,
    startCall,
    syncRemoteMessages,
    retryOutboxMessage,
    pushNotification,
    world,
  } = useAppStore();

  const role = currentUserRole ?? 'me';
  const partnerRole = role === 'me' ? 'partner' : 'me';
  const me = profiles[role];
  const partner = profiles[partnerRole];
  const activeConversationId = conversationId || (pairCode ? `conv-${pairCode.toLowerCase()}` : CONVERSATION_ID);

  const streakCount = Math.max(1, world?.streakDays || 1);
  const [streakToast, setStreakToast] = useState(false);
  const [viewingSnap, setViewingSnap] = useState<Message | null>(null);

  const [text, setText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [floatingHeartKey, setFloatingHeartKey] = useState(0);
  const [stormKey, setStormKey] = useState(0);
  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File;
    url: string;
    type: 'image' | 'video';
    name: string;
  } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [ttlSec, setTtlSec] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [doubleTapHeartId, setDoubleTapHeartId] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('What should we do tonight?');
  const [pollOpt1, setPollOpt1] = useState('Movie & snacks');
  const [pollOpt2, setPollOpt2] = useState('Late night drive');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [whisperMode, setWhisperMode] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [livePartnerTyping, setLivePartnerTyping] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [failedMediaIds, setFailedMediaIds] = useState<Record<string, boolean>>({});
  const attemptedRefreshRef = useRef<Map<string, number>>(new Map());

  const presenceRef = useRef<OpenPresenceClient | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    void syncRemoteMessages();
    void clearDeliveredChatNotifications();
    const handleOnline = () => {
      void syncRemoteMessages();
      void flushOutbox(sendOutboxMessageToSupabase);
    };
    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void clearDeliveredChatNotifications();
      }
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisible);
    void flushOutbox(sendOutboxMessageToSupabase);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [me.id, activeConversationId, syncRemoteMessages]);

  useEffect(() => {
    if (settings.readReceipts) markAllRead();
  }, [messages.length, settings.readReceipts, markAllRead]);

  useEffect(() => {
    const roomKey = coupleId || pairCode;
    const client = new OpenPresenceClient(
      role,
      roomKey,
      (snap) => {
        updateProfile(partnerRole, {
          online: snap.online,
          last_seen: snap.lastSeen,
        });
        setLivePartnerTyping(snap.typing);
      },
      (incoming) => {
        receiveLiveMessage(incoming);
      },
      me.id,
      partner.id
    );
    presenceRef.current = client;
    client.start(true);
    return () => {
      client.stop();
      presenceRef.current = null;
    };
  }, [role, partnerRole, coupleId, pairCode, me.id, partner.id, updateProfile, receiveLiveMessage]);

  const lastBroadcastedRef = useRef<string | null>(null);
  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (!latest || latest.sender_id !== me.id || lastBroadcastedRef.current === latest.id) return;
    if (latest.media?.isObjectUrl && latest.media.url.startsWith('blob:')) return;
    lastBroadcastedRef.current = latest.id;
    presenceRef.current?.broadcastMessage(latest);
  }, [messages, me.id]);

  useEffect(() => {
    presenceRef.current?.setInvisible(!me.online, true);
  }, [me.online]);

  useEffect(() => {
    presenceRef.current?.setTyping(text.trim().length > 0, true);
  }, [text]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, partnerTyping]);

  const hasExpiring = useMemo(() => messages.some((m) => Boolean(m.expires_at)), [messages]);
  useEffect(() => {
    if (!hasExpiring) return;
    const t = setInterval(() => {
      setNowTick(Date.now());
      purgeExpiredMessages();
    }, 1000);
    return () => clearInterval(t);
  }, [hasExpiring, purgeExpiredMessages]);

  const pinnedMessage = useMemo(
    () => messages.find((m) => m.pinned_at && !m.deleted_at) ?? null,
    [messages]
  );

  const sharedMedia = useMemo(
    () =>
      messages
        .filter((m) => !m.deleted_at && m.media && (m.kind === 'image' || m.kind === 'video'))
        .slice(-6)
        .reverse(),
    [messages]
  );

  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter((m) => m.body?.toLowerCase().includes(q));
  }, [messages, searchQuery]);

  function sendAndSync(payload: Parameters<typeof sendMessage>[0]) {
    const created = sendMessage(payload);
    const outboxPayload: Record<string, unknown> = {};
    if (created.sticker_id) outboxPayload.sticker_id = created.sticker_id;
    if (created.gif_id) outboxPayload.gif_id = created.gif_id;
    if (created.gif_url) outboxPayload.gif_url = created.gif_url;
    if (created.gif_title) outboxPayload.gif_title = created.gif_title;
    if (created.poll) outboxPayload.poll = created.poll;
    if (created.song) outboxPayload.song = created.song;
    if (created.media) outboxPayload.media = created.media;
    if (created.revealed) outboxPayload.revealed = created.revealed;
    if (created.saved_in_chat) outboxPayload.saved_in_chat = created.saved_in_chat;
    if (created.is_snap) outboxPayload.is_snap = created.is_snap;
    if (created.reply_preview) outboxPayload.reply_preview = created.reply_preview;

    // 1. Instant WebSocket broadcast over live room channel
    if (!(created.media?.isObjectUrl && created.media.url.startsWith('blob:'))) {
      lastBroadcastedRef.current = created.id;
      presenceRef.current?.broadcastMessage(created);
    }

    const outboxItem = {
      client_id: created.client_id,
      conversation_id: created.conversation_id,
      sender_id: created.sender_id,
      kind: created.kind,
      body: created.body,
      reply_to_id: created.reply_to_id,
      expires_at: created.expires_at,
      payload: outboxPayload,
      status: 'pending' as const,
      attempts: 0,
      created_at: created.created_at,
    };

    // 2. Direct low-latency Supabase upsert + IndexedDB fallback only if offline or failed
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOffline) {
      void enqueueOutbox(outboxItem);
    } else {
      void sendOutboxMessageToSupabase(outboxItem).then((res) => {
        if (res.ok) {
          patchMessageMedia(created.client_id, {
            url: created.media?.url || '',
            status: 'sent',
          });
          void removeOutboxItem(created.client_id);
        } else {
          void enqueueOutbox(outboxItem);
        }
      });
    }
    return created;
  }

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = text.trim().slice(0, 4000);

    if (pendingAttachment) {
      const attach = pendingAttachment;
      const mediaId = `med-${Date.now()}`;
      const clientId = generateMessageUuid();

      // Optimistic instant local display using the exact same clientId
      const created = sendMessage({
        client_id: clientId,
        kind: attach.type,
        body: trimmed || null,
        media: {
          id: mediaId,
          type: attach.type,
          url: attach.url,
          caption: trimmed || attach.name,
          isObjectUrl: true,
        },
        reply_to_id: replyTo?.id ?? null,
        ttlSec,
      });

      setPendingAttachment(null);
      setText('');
      setReplyTo(null);
      setPickerOpen(false);

      // Asynchronous background upload to Supabase Storage & Database
      registerPendingMediaBlob(clientId, attach.file);
      void (async () => {
        try {
          const res = await uploadPrivateMedia({
            conversationId: activeConversationId,
            ownerId: me.id,
            file: attach.file,
          });

          if ('error' in res) {
            if (UUID_RE.test(activeConversationId)) {
              patchMessageMedia(clientId, {
                url: attach.url,
                isObjectUrl: true,
                status: 'failed',
                lastError: res.error,
              });
              pushNotification('photo', 'Photo upload failed', res.error, '/chats');
              return;
            }
          }

          clearPendingMediaBlob(clientId);
          const permanentUrl = 'signedUrl' in res ? res.signedUrl : attach.url;
          const storagePath = 'storagePath' in res ? res.storagePath : undefined;

          const finalizedMedia = {
            id: mediaId,
            type: attach.type,
            url: permanentUrl,
            ...(storagePath ? { storage_path: storagePath } : {}),
            caption: trimmed || attach.name,
            isObjectUrl: !('signedUrl' in res),
          };

          const outboxItem = {
            client_id: clientId,
            conversation_id: activeConversationId,
            sender_id: me.id,
            kind: attach.type,
            body: trimmed || null,
            reply_to_id: created.reply_to_id,
            expires_at: created.expires_at,
            payload: {
              media: {
                id: mediaId,
                type: attach.type,
                url: permanentUrl,
                ...(storagePath ? { storage_path: storagePath } : {}),
                caption: trimmed || attach.name,
              },
              ...(created.reply_preview ? { reply_preview: created.reply_preview } : {}),
            },
            status: 'pending' as const,
            attempts: 0,
            created_at: created.created_at,
          };

          const dbRes = await sendOutboxMessageToSupabase(outboxItem);
          if (dbRes.ok) {
            patchMessageMedia(clientId, {
              url: permanentUrl,
              storage_path: storagePath,
              isObjectUrl: !('signedUrl' in res),
              status: 'sent',
              lastError: undefined,
            });
            presenceRef.current?.broadcastMessage({
              ...created,
              media: finalizedMedia,
              status: 'sent',
            });
            void removeOutboxItem(clientId);
          } else {
            await enqueueOutbox(outboxItem);
            patchMessageMedia(clientId, {
              url: permanentUrl,
              storage_path: storagePath,
              isObjectUrl: !('signedUrl' in res),
              status: 'failed',
              lastError: dbRes.error || 'Could not sync photo to chat.',
            });
            pushNotification('photo', 'Photo sync delayed', dbRes.error || 'Tap Failed on the photo to retry.', '/chats');
          }
        } catch (err) {
          console.warn('Media upload to Supabase error:', err);
          patchMessageMedia(clientId, {
            url: attach.url,
            isObjectUrl: true,
            status: 'failed',
            lastError: 'Upload failed',
          });
          pushNotification('photo', 'Photo upload failed', 'Tap Failed on the photo to retry.', '/chats');
        }
      })();

      return;
    }

    if (!trimmed) return;

    if (editingMsg) {
      editMessage(editingMsg.id, trimmed);
      setEditingMsg(null);
      setText('');
      return;
    }

    const kind = whisperMode ? 'whisper' : 'text';
    sendAndSync({
      kind,
      body: trimmed,
      reply_to_id: replyTo?.id ?? null,
      ttlSec,
    });
    setWhisperMode(false);
    setText('');
    setReplyTo(null);
    setPickerOpen(false);
  }

  async function attachMediaFile(file: File) {
    const kind = await detectChatMediaKindAsync(file);
    if (!kind) {
      pushNotification('photo', 'Unsupported file', 'Please choose a photo (JPG, PNG, WebP, HEIC, GIF) or video (MP4, MOV, WebM).');
      return;
    }
    if (pendingAttachment) URL.revokeObjectURL(pendingAttachment.url);
    const url = URL.createObjectURL(file);
    setPendingAttachment({ file, url, type: kind, name: file.name || 'Dropped media' });
  }

  function handleFileAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    void attachMediaFile(file);
    e.target.value = '';
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const item = Array.from(e.clipboardData?.items || []).find((it) => it.type.startsWith('image/'));
    const file = item?.getAsFile();
    if (file) {
      e.preventDefault();
      void attachMediaFile(file);
    }
  }

  function handleListScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 180);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) void attachMediaFile(file);
      }}
      className="flex h-full relative select-none bg-[var(--surface-canvas)] overflow-hidden"
    >
      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-center justify-center">
          <div className="surface-card rounded-[20px] px-6 py-4 border border-[var(--accent-primary)] text-sm font-semibold text-[var(--text-primary)]">
            Drop photo or video to attach
          </div>
        </div>
      )}

      {/* Main Conversation Column */}
      <div className="flex flex-col flex-1 min-w-0 h-full relative">
      {/* Canonical 56dp Sticky Header */}
      <header
        style={{ zIndex: 'var(--z-bars)' }}
        className="surface-card sticky top-0 px-4 pt-[env(safe-area-inset-top)] box-content h-14 flex items-center justify-between gap-2 border-x-0 border-t-0 rounded-none"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Back to home"
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 -ml-1 active:scale-95 transition-all"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <AvatarBubble profile={partner} size="md" showOnline />
          <div className="min-w-0 flex-1 text-left">
            <div className="flex items-center gap-1.5">
              <h1 className="font-semibold text-base text-[var(--text-primary)] truncate leading-tight">
                {partner.display_name}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setStreakToast(true);
                  setTimeout(() => setStreakToast(false), 3200);
                }}
                title={`${streakCount} day love streak! Tap for info`}
                className="min-h-[44px] min-w-[44px] -my-2 px-2 rounded-full bg-amber-500/12 border border-amber-500/35 text-[var(--semantic-warning)] text-[11px] font-bold flex items-center justify-center gap-1 tabular-nums shrink-0"
              >
                <Flame className="h-3.5 w-3.5 fill-current" />
                <span>{streakCount}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => updateProfile(role, { online: !me.online })}
              className="min-h-[44px] min-w-[44px] -my-2 flex items-center text-[11px] truncate text-left w-full"
              title="Tap to toggle your Online/Offline status"
            >
              <span
                className={
                  partnerTyping || livePartnerTyping
                    ? 'text-[var(--accent-primary)] font-medium'
                    : partner.online
                    ? 'text-[var(--semantic-success)] font-medium'
                    : 'text-[var(--text-muted)]'
                }
              >
                {partnerTyping || livePartnerTyping
                  ? 'typing…'
                  : formatWhatsAppLastSeen(partner.online, partner.last_seen)}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              sendHeartbeat();
              playSoftChime('whisper');
              triggerHeartbeatHaptic();
              setFloatingHeartKey((k) => k + 1);
            }}
            aria-label="Send Love Pulse"
            title="Send an instant Heartbeat Pulse to partner"
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 flex items-center justify-center text-[var(--accent-primary)] transition-transform active:scale-95"
          >
            <HeartPulse className="h-4 w-4" />
          </button>

          <button
            onClick={() => startCall('voice')}
            aria-label="Voice call"
            title="Voice call"
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken text-[var(--text-secondary)] hover:text-[var(--semantic-success)] flex items-center justify-center transition-colors"
          >
            <Phone className="h-4 w-4" />
          </button>

          <button
            onClick={() => startCall('video')}
            aria-label="Video call"
            title="Video call"
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken text-[var(--text-secondary)] hover:text-[var(--accent-primary)] flex items-center justify-center transition-colors"
          >
            <Video className="h-4 w-4" />
          </button>

          <button
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search messages"
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="hidden sm:flex relative min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadNotifs > 0 && (
              <span className="absolute top-1.5 right-1.5 h-4 min-w-[16px] px-1 rounded-full bg-[var(--accent-primary)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotifs}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            aria-label="Toggle thread details"
            title="Thread details"
            className={`hidden xl:flex min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] items-center justify-center transition-colors ${
              inspectorOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'surface-sunken text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Search & Pinned Bars */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-4 py-2 glass border-b border-white/10 flex items-center gap-2 overflow-hidden"
          >
            <Search className="h-4 w-4 text-white/50" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your private messages..."
              className="flex-1 bg-transparent text-sm outline-none"
              autoFocus
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-xs text-white/60">
                Clear
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {pinnedMessage && (
        <div className="px-4 py-2 bg-violet-glow/15 border-b border-violet-glow/25 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="h-3.5 w-3.5 text-rose-glow shrink-0" />
            <span className="truncate text-white/85">
              Pinned: {pinnedMessage.body || pinnedMessage.media?.caption || 'Media memory'}
            </span>
          </div>
          <button onClick={() => togglePin(pinnedMessage.id)} className="text-white/60 hover:text-white">
            Unpin
          </button>
        </div>
      )}

      {/* Messages List */}
      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 no-scrollbar relative"
      >
        {filteredMessages.length === 0 ? (
          <div className="h-full flex items-center justify-center p-6">
            <EmptyState
              icon={searchQuery ? '🔍' : '💌'}
              title={searchQuery ? COPY.chat.searchEmptyTitle(searchQuery) : COPY.chat.emptyTitle}
              description={searchQuery ? COPY.chat.searchEmptyDesc : COPY.chat.emptyDescForPartner(partner.display_name)}
              actionLabel={searchQuery ? COPY.actions.clear : COPY.chat.emptyAction}
              onAction={() => {
                if (searchQuery) {
                  setSearchQuery('');
                } else {
                  setText('Thinking of you ❤️');
                }
              }}
            />
          </div>
        ) : (
          filteredMessages.map((msg, idx) => {
          const isMe = msg.sender_id === me.id;
          const prev = filteredMessages[idx - 1];
          const next = filteredMessages[idx + 1];
          const showDay = !prev || formatDayLabel(prev.created_at) !== formatDayLabel(msg.created_at);
          const sameGroupAsPrev =
            !showDay &&
            prev &&
            prev.sender_id === msg.sender_id &&
            Math.abs(new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime()) <= 120_000;
          const sameGroupAsNext =
            next &&
            formatDayLabel(next.created_at) === formatDayLabel(msg.created_at) &&
            next.sender_id === msg.sender_id &&
            Math.abs(new Date(next.created_at).getTime() - new Date(msg.created_at).getTime()) <= 120_000;
          const showSender = !sameGroupAsPrev;
          const showMeta =
            !sameGroupAsNext ||
            Boolean(msg.edited_at) ||
            Boolean(msg.saved_in_chat) ||
            msg.status === 'failed' ||
            msg.status === 'sending' ||
            msg.status === 'queued';
          const replyTarget = msg.reply_to_id
            ? messages.find((m) => m.id === msg.reply_to_id || m.client_id === msg.reply_to_id)
            : null;
          const replyPreview = replyTarget
            ? {
                id: replyTarget.id,
                sender_id: replyTarget.sender_id,
                kind: replyTarget.kind,
                body: replyTarget.body || replyTarget.media?.caption || null,
              }
            : msg.reply_preview ?? null;
          const sticker = msg.sticker_id ? STICKER_CATALOG.find((s) => s.id === msg.sticker_id) : null;
          const gifSrc =
            msg.gif_url ??
            (msg.gif_id ? ANIMATED_GIF_CATALOG.find((g) => g.id === msg.gif_id)?.url : null);
          const remainingSec = msg.expires_at
            ? Math.max(0, Math.ceil((new Date(msg.expires_at).getTime() - nowTick) / 1000))
            : null;
          const isStandardBubble =
            !msg.deleted_at && !msg.saved_in_chat && msg.kind !== 'sticker' && msg.kind !== 'love_note';

          return (
            <div key={msg.id} id={`msg-${msg.id}`} className={sameGroupAsPrev ? 'mt-0.5' : 'mt-2'}>
              {showDay && (
                <div className="flex justify-center my-3">
                  <span className="px-3 py-0.5 rounded-full glass text-[11px] text-[var(--text-muted)]">
                    {formatDayLabel(msg.created_at)}
                  </span>
                </div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2 }}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                {showSender && (
                  <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 px-1 ${isMe ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`}>
                    {isMe ? 'You' : partner.display_name}
                  </span>
                )}
                <div
                  onClick={() => setActiveMenuId(activeMenuId === msg.id ? null : msg.id)}
                  onDoubleClick={() => {
                    if (msg.deleted_at) return;
                    toggleReaction(msg.id, '❤️');
                    setDoubleTapHeartId(msg.id);
                    setTimeout(() => setDoubleTapHeartId(null), 700);
                  }}
                  style={
                    isStandardBubble
                      ? isMe
                        ? { background: 'var(--bubble-mine)', color: 'var(--bubble-text-mine)' }
                        : { background: 'var(--bubble-theirs)', color: 'var(--bubble-text-theirs)' }
                      : undefined
                  }
                  className={`relative max-w-[78%] cursor-pointer group transition-all ${
                    msg.deleted_at
                      ? 'surface-sunken rounded-[20px] px-3.5 py-2 italic text-[var(--text-muted)] text-xs'
                      : msg.saved_in_chat
                      ? 'border-l-4 border-[var(--accent-primary)] surface-card rounded-[20px] px-3.5 py-2.5 text-[var(--text-primary)]'
                      : msg.kind === 'sticker'
                      ? 'p-1'
                      : msg.kind === 'love_note'
                      ? 'rounded-[20px] p-4 surface-card border border-[var(--accent-primary)]/40 text-[var(--text-primary)]'
                      : isMe
                      ? 'rounded-[20px] rounded-br-[6px] px-4 py-2.5 shadow-sm'
                      : 'rounded-[20px] rounded-bl-[6px] px-4 py-2.5 border border-[var(--border-subtle)] shadow-sm'
                  }`}
                >
                  {msg.deleted_at ? (
                    <span>This message was unsent</span>
                  ) : (
                    <>
                      {replyPreview && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (replyTarget) {
                              document
                                .getElementById(`msg-${replyTarget.id}`)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }
                          }}
                          className="mb-1.5 pl-2.5 pr-2 py-1 rounded-lg bg-black/15 border-l-2 border-current/50 text-[11px] opacity-85 truncate block text-left w-full hover:opacity-100"
                        >
                          <span className="font-semibold">
                            {replyPreview.sender_id === me.id ? 'You' : partner.display_name}:{' '}
                          </span>
                          {replyPreview.body ||
                            (replyPreview.kind === 'image'
                              ? 'Photo'
                              : replyPreview.kind === 'video'
                              ? 'Video'
                              : replyPreview.kind === 'voice'
                              ? 'Voice note'
                              : replyPreview.kind === 'sticker'
                              ? 'Sticker'
                              : replyPreview.kind === 'gif'
                              ? 'GIF'
                              : 'Media')}
                        </button>
                      )}

                      {doubleTapHeartId === msg.id && (
                        <motion.div
                          initial={{ scale: 0.4, opacity: 1 }}
                          animate={{ scale: 1.5, y: -24, opacity: 0 }}
                          transition={{ duration: 0.65 }}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl z-30"
                        >
                          ❤️
                        </motion.div>
                      )}

                      {msg.kind === 'love_note' && (
                        <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-rose-soft mb-1 font-semibold">
                          <Heart className="h-3 w-3 fill-rose-glow text-rose-glow" /> Love Note
                        </div>
                      )}

                      {msg.kind === 'sticker' && sticker && <StickerCard sticker={sticker} size="lg" />}

                      {msg.kind === 'gif' && gifSrc && (
                        <div className="relative overflow-hidden rounded-2xl border border-white/20 w-52 sm:w-60 bg-ink-900/60">
                          <img
                            src={gifSrc}
                            alt={msg.gif_title || 'Animated GIF'}
                            className="w-full h-auto object-cover block"
                          />
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/65 text-[9px] font-bold tracking-wider text-white">
                            GIF
                          </span>
                        </div>
                      )}

                      {msg.media && (msg.kind === 'image' || msg.kind === 'video') && (
                        msg.is_snap && !msg.saved_in_chat ? (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              markSnapViewed(msg.id);
                              setViewingSnap(msg);
                            }}
                            className={`flex items-center gap-3 p-3 rounded-[14px] border transition-colors cursor-pointer select-none ${
                              msg.snap_viewed || msg.read_at
                                ? 'surface-sunken border-[var(--border-subtle)]'
                                : msg.kind === 'video'
                                ? 'bg-amber-500/12 border-amber-500/40'
                                : 'bg-[var(--accent-soft)] border-[var(--accent-primary)]/40'
                            }`}
                          >
                            <div
                              className={`h-9 w-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                                msg.snap_viewed || msg.read_at
                                  ? msg.kind === 'video'
                                    ? 'border border-amber-500/60 text-[var(--semantic-warning)]'
                                    : 'border border-[var(--accent-primary)]/60 text-[var(--accent-primary)]'
                                  : msg.kind === 'video'
                                  ? 'bg-[var(--semantic-warning)] text-white'
                                  : 'bg-[var(--accent-primary)] text-white'
                              }`}
                            >
                              {msg.snap_viewed || msg.read_at ? (
                                msg.kind === 'video' ? <Play className="h-4 w-4" /> : <Square className="h-4 w-4" />
                              ) : (
                                msg.kind === 'video' ? <Play className="h-4 w-4 fill-white" /> : <Square className="h-4 w-4 fill-white" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0 pr-1 text-left">
                              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 leading-tight">
                                <span>
                                  {msg.snap_viewed || msg.read_at
                                    ? 'Opened'
                                    : msg.kind === 'video'
                                    ? 'New Video Snap'
                                    : 'New Snap'}
                                </span>
                                {!(msg.snap_viewed || msg.read_at) && (
                                  <span className={`h-2 w-2 rounded-full ${msg.kind === 'video' ? 'bg-[var(--semantic-warning)]' : 'bg-[var(--accent-primary)]'}`} />
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {msg.snap_viewed || msg.read_at ? 'Tap to replay' : 'Tap to view'} &middot; {formatTime(msg.created_at)}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              openMediaViewer(msg.id);
                            }}
                            className="mb-1.5 overflow-hidden rounded-2xl border border-white/15 cursor-pointer"
                          >
                            {msg.saved_in_chat && (
                              <div className="flex items-center gap-1.5 px-3 py-1 bg-black/50 text-[10px] text-white/90 font-medium">
                                <BookmarkCheck className="h-3.5 w-3.5 text-rose-soft" /> Saved in Chat
                              </div>
                            )}
                            {msg.kind === 'image' ? (
                              failedMediaIds[msg.id] ? (
                                <div className="h-36 w-52 flex flex-col items-center justify-center gap-1 bg-black/25 text-xs text-[var(--text-muted)] px-3 text-center">
                                  <ImagePlus className="h-5 w-5 opacity-60" />
                                  <span>Photo unavailable</span>
                                </div>
                              ) : (
                                <img
                                  src={msg.media.url}
                                  alt={msg.media.caption || 'Shared photo'}
                                  onError={() => {
                                    const lastTry = attemptedRefreshRef.current.get(msg.id) ?? 0;
                                    if (msg.media?.storage_path && Date.now() - lastTry > 20_000) {
                                      attemptedRefreshRef.current.set(msg.id, Date.now());
                                      void getSignedMediaUrl(msg.media.storage_path, true).then((fresh) => {
                                        if (fresh) {
                                          setFailedMediaIds((prev) => ({ ...prev, [msg.id]: false }));
                                          patchMessageMedia(msg.id, { url: fresh, isObjectUrl: false });
                                        } else {
                                          setFailedMediaIds((prev) => ({ ...prev, [msg.id]: true }));
                                        }
                                      });
                                    } else {
                                      setFailedMediaIds((prev) => ({ ...prev, [msg.id]: true }));
                                    }
                                  }}
                                  className="max-h-60 w-full object-cover"
                                />
                              )
                            ) : (
                              <video
                                src={msg.media.url}
                                onError={() => {
                                  const lastTry = attemptedRefreshRef.current.get(msg.id) ?? 0;
                                  if (msg.media?.storage_path && Date.now() - lastTry > 20_000) {
                                    attemptedRefreshRef.current.set(msg.id, Date.now());
                                    void getSignedMediaUrl(msg.media.storage_path, true).then((fresh) => {
                                      if (fresh) {
                                        patchMessageMedia(msg.id, { url: fresh, isObjectUrl: false });
                                      }
                                    });
                                  }
                                }}
                                className="max-h-60 w-full object-cover"
                                muted
                              />
                            )}
                          </div>
                        )
                      )}

                      {msg.kind === 'voice' && msg.media && (
                        <VoiceMessagePlayer
                          url={msg.media.url}
                          storagePath={msg.media.storage_path}
                          durationSec={msg.media.durationSec}
                        />
                      )}

                      {msg.kind === 'poll' && msg.poll && (
                        <div className="space-y-2 min-w-[210px]">
                          <div className="text-xs font-bold flex items-center gap-1.5">
                            <BarChart2 className="h-3.5 w-3.5 text-rose-soft" /> {msg.poll.question}
                          </div>
                          <div className="space-y-1.5">
                            {msg.poll.options.map((opt) => {
                              const total = msg.poll!.options.reduce((s, o) => s + o.votes.length, 0);
                              const pct = total ? Math.round((opt.votes.length / total) * 100) : 0;
                              const voted = opt.votes.includes(me.id);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    votePoll(msg.id, opt.id);
                                  }}
                                  className={`relative w-full text-left rounded-xl px-3 py-1.5 text-xs overflow-hidden border transition-colors ${
                                    voted ? 'border-white/50 bg-white/15' : 'border-white/15 bg-black/20'
                                  }`}
                                >
                                  <span
                                    className="absolute inset-y-0 left-0 bg-white/15 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <span className="relative z-10 flex items-center justify-between gap-2">
                                    <span>{opt.label}</span>
                                    <span className="text-[10px] opacity-80">{pct}%</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {msg.kind === 'whisper' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!msg.revealed) revealWhisper(msg.id);
                          }}
                          className={`text-left w-full rounded-2xl p-3 border transition-all ${
                            msg.revealed
                              ? 'bg-violet-glow/15 border-violet-glow/35'
                              : 'bg-white/5 border-white/20 backdrop-blur-md'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-rose-soft font-semibold mb-1">
                            <EyeOff className="h-3 w-3" /> {msg.revealed ? 'Secret Whisper Revealed' : 'Secret Whisper • Tap to reveal'}
                          </div>
                          <p
                            className={`text-sm leading-relaxed transition-all duration-300 ${
                              msg.revealed ? 'blur-0 opacity-100' : 'blur-sm select-none opacity-65'
                            }`}
                          >
                            {msg.body}
                          </p>
                        </button>
                      )}

                      {msg.kind === 'song' && msg.song && (
                        <div className="rounded-2xl bg-black/30 border border-white/15 p-3 flex items-center gap-3 min-w-[210px]">
                          <div className="h-10 w-10 rounded-xl bg-love-gradient flex items-center justify-center shrink-0 shadow-glow-pink">
                            <Music className="h-5 w-5 text-white" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[10px] uppercase tracking-wider text-rose-soft font-semibold">
                              Dedicated to you
                            </div>
                            <div className="text-xs font-bold truncate">{msg.song.title}</div>
                            <div className="text-[11px] text-white/60 truncate">{msg.song.artist}</div>
                          </div>
                          <div className="flex items-end gap-0.5 h-5 shrink-0">
                            {[0, 1, 2, 3].map((bar) => (
                              <motion.span
                                key={bar}
                                animate={{ height: ['25%', '95%', '40%', '85%', '25%'] }}
                                transition={{ duration: 1.1 + bar * 0.15, repeat: Infinity, ease: 'easeInOut' }}
                                className="w-1 rounded-full bg-rose-glow"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.body && msg.kind !== 'voice' && msg.kind !== 'whisper' && msg.kind !== 'song' && (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {renderSafeTextWithLinks(msg.body)}
                        </p>
                      )}

                      {(showMeta || remainingSec !== null) && (
                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-75">
                        {remainingSec !== null && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-mono text-[9px] tabular-nums">
                            {remainingSec}s
                          </span>
                        )}
                        {msg.saved_in_chat && (
                          <span className="text-[9px] font-semibold flex items-center gap-0.5">
                            <BookmarkCheck className="h-3 w-3" /> Saved
                          </span>
                        )}
                        {msg.edited_at && <span>edited</span>}
                        {!sameGroupAsNext && <span className="tabular-nums">{formatTime(msg.created_at)}</span>}
                        {isMe && (
                          <span className="flex items-center gap-1 font-semibold text-[10px]">
                            {msg.status === 'failed' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void retryOutboxMessage(msg.client_id);
                                }}
                                className="flex items-center gap-1 text-rose-400 hover:text-rose-300 active:scale-95 transition-transform underline underline-offset-2 min-h-[24px]"
                                title="Tap to retry sending message"
                              >
                                <AlertCircle className="h-3 w-3 text-rose-400 animate-pulse" />
                                {COPY.outbox.failed}
                              </button>
                            ) : msg.status === 'sending' ? (
                              <span className="flex items-center gap-1 text-amber-300/90">
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                {COPY.outbox.sending}
                              </span>
                            ) : msg.status === 'queued' ? (
                              <span className="flex items-center gap-1 opacity-75">
                                <Clock className="h-2.5 w-2.5" />
                                {COPY.outbox.queued}
                              </span>
                            ) : !sameGroupAsNext && msg.read_at ? (
                              <span className="flex items-center gap-0.5 text-sky-200">
                                Opened
                              </span>
                            ) : !sameGroupAsNext ? (
                              <span className="flex items-center gap-0.5 opacity-80">
                                Delivered
                              </span>
                            ) : null}
                          </span>
                        )}
                      </div>
                      )}
                    </>
                  )}
                </div>

                {/* Reactions Row */}
                {msg.reactions.length > 0 && (
                  <motion.div
                    key={`${msg.id}-${msg.reactions.length}-${floatingHeartKey}`}
                    initial={{ scale: 0.7 }}
                    animate={{ scale: 1 }}
                    className="flex gap-1 -mt-1.5 px-2 z-10"
                  >
                    {Array.from(new Set(msg.reactions.map((r) => r.emoji))).map((em) => {
                      const matches = msg.reactions.filter((r) => r.emoji === em);
                      const reactedByMe = matches.some((r) => r.user_id === me.id);
                      return (
                        <button
                          key={em}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleReaction(msg.id, em);
                          }}
                          className={`px-1.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm border text-[11px] ${
                            reactedByMe
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)]/60 text-[var(--text-primary)]'
                              : 'glass-strong border-white/15 text-[var(--text-primary)]'
                          }`}
                        >
                          <RealEmoji emoji={em} size={14} />
                          {matches.length > 1 && <span className="font-semibold tabular-nums">{matches.length}</span>}
                        </button>
                      );
                    })}
                  </motion.div>
                )}

                {/* Quick Action Popover */}
                <AnimatePresence>
                  {activeMenuId === msg.id && !msg.deleted_at && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="mt-1.5 glass-strong rounded-2xl p-2 flex items-center gap-1.5 shadow-glass z-20"
                    >
                      {REACTION_CHOICES.map((em) => (
                        <button
                          key={em}
                          onClick={() => {
                            toggleReaction(msg.id, em);
                            setFloatingHeartKey((k) => k + 1);
                            setActiveMenuId(null);
                          }}
                          className="h-8 w-8 rounded-full hover:bg-white/15 flex items-center justify-center transition-transform hover:scale-125"
                        >
                          <RealEmoji emoji={em} size={18} />
                        </button>
                      ))}
                      <span className="w-px h-4 bg-white/15 mx-0.5" />
                      <button
                        onClick={() => {
                          setReplyTo(msg);
                          setActiveMenuId(null);
                        }}
                        aria-label="Reply"
                        className="p-1.5 rounded-lg hover:bg-white/10 text-white/75"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          togglePin(msg.id);
                          setActiveMenuId(null);
                        }}
                        aria-label="Pin"
                        className="p-1.5 rounded-lg hover:bg-white/10 text-white/75"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          toggleSaveInChat(msg.id);
                          setActiveMenuId(null);
                        }}
                        aria-label="Save in Chat"
                        title={msg.saved_in_chat ? 'Remove from Chat' : 'Save in Chat'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          msg.saved_in_chat
                            ? 'bg-rose-500/25 text-rose-soft'
                            : 'hover:bg-white/10 text-white/75 hover:text-white'
                        }`}
                      >
                        <BookmarkCheck className="h-3.5 w-3.5" />
                      </button>
                      {msg.body && (
                        <button
                          onClick={() => {
                            void navigator.clipboard?.writeText(msg.body || '');
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                            setActiveMenuId(null);
                          }}
                          aria-label="Copy"
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/75"
                        >
                          {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      {msg.media?.type === 'image' && (
                        <button
                          onClick={() => {
                            addMemory({
                              title: msg.body || msg.media?.caption || 'Chat Snapshot',
                              date: new Date().toISOString().slice(0, 10),
                              note: 'Saved from private chat',
                              image_url: msg.media!.url,
                              storage_path: msg.media!.storage_path,
                              favorite: true,
                            });
                            pushNotification('photo', 'Saved to Memories', 'Added to your shared gallery.');
                            setActiveMenuId(null);
                          }}
                          aria-label="Save to Memories"
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-soft"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isMe && msg.kind === 'text' && (
                        <button
                          onClick={() => {
                            setEditingMsg(msg);
                            setText(msg.body ?? '');
                            setActiveMenuId(null);
                          }}
                          aria-label="Edit"
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/75"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isMe && (
                        <button
                          onClick={() => {
                            deleteMessage(msg.id);
                            setActiveMenuId(null);
                          }}
                          aria-label="Delete"
                          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          );
        })
        )}

        {partnerTyping && (
          <div className="flex items-center gap-1.5 glass rounded-2xl px-4 py-2.5 w-fit">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.16 }}
                className="h-2 w-2 rounded-full bg-rose-glow"
              />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Scroll to Bottom Floating Button */}
      <AnimatePresence>
        {showScrollBottom && (
          <motion.button
            initial={{ opacity: 0, scale: 0.85, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 8 }}
            onClick={() => endRef.current?.scrollIntoView({ behavior: 'smooth' })}
            aria-label="Scroll to latest message"
            className="absolute right-5 bottom-20 z-20 h-9 w-9 rounded-full glass-strong border border-rose-glow/40 shadow-glow-pink flex items-center justify-center text-white"
          >
            <ArrowDown className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Composer Area */}
      <div className="px-3 pt-1 pb-[max(0.65rem,env(safe-area-inset-bottom))] space-y-2">
        <AnimatePresence>
          {pollOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="glass-strong rounded-3xl p-3.5 space-y-2 border border-rose-glow/30"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-rose-soft">
                  <BarChart2 className="h-3.5 w-3.5" /> Couple Mini-Poll
                </span>
                <button type="button" onClick={() => setPollOpen(false)}>
                  <X className="h-4 w-4 text-white/60" />
                </button>
              </div>
              <input
                value={pollQ}
                onChange={(e) => setPollQ(e.target.value)}
                placeholder="Ask a question…"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={pollOpt1}
                  onChange={(e) => setPollOpt1(e.target.value)}
                  placeholder="Option 1"
                  className="rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs outline-none"
                />
                <input
                  value={pollOpt2}
                  onChange={(e) => setPollOpt2(e.target.value)}
                  placeholder="Option 2"
                  className="rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!pollQ.trim() || !pollOpt1.trim() || !pollOpt2.trim()) return;
                  sendAndSync({
                    kind: 'poll',
                    poll: {
                      question: pollQ.trim(),
                      options: [
                        { id: 'opt-1', label: pollOpt1.trim(), votes: [] },
                        { id: 'opt-2', label: pollOpt2.trim(), votes: [] },
                      ],
                    },
                  });
                  setPollOpen(false);
                }}
                className="w-full py-2 rounded-xl bg-love-gradient text-xs font-semibold text-white"
              >
                Send Poll
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {pendingAttachment && (
          <div className="glass-strong rounded-2xl p-2.5 flex items-center gap-3 border border-rose-glow/30">
            <div className="h-14 w-14 rounded-xl overflow-hidden bg-black/40 shrink-0">
              {pendingAttachment.type === 'image' ? (
                <img src={pendingAttachment.url} alt="Attachment preview" className="h-full w-full object-cover" />
              ) : (
                <video src={pendingAttachment.url} className="h-full w-full object-cover" muted />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium truncate">{pendingAttachment.name}</div>
              <div className="text-[10px] text-rose-soft">Add a caption below or tap Send</div>
            </div>
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(pendingAttachment.url);
                setPendingAttachment(null);
              }}
              aria-label="Remove attachment"
              className="h-8 w-8 rounded-full glass flex items-center justify-center text-white/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <AnimatePresence>
          {pickerOpen && (
            <StickerPicker
              onSelectSticker={(stk) => {
                sendAndSync({ kind: 'sticker', sticker_id: stk.id, ttlSec });
                setPickerOpen(false);
              }}
              onSelectEmoji={(em) => setText((t) => t + em)}
              onSelectGif={(gif) => {
                sendAndSync({
                  kind: 'gif',
                  gif_id: gif.id,
                  gif_url: gif.url,
                  gif_title: gif.title,
                  ttlSec,
                });
                setPickerOpen(false);
              }}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </AnimatePresence>

        {(replyTo || editingMsg) && (
          <div className="glass rounded-2xl px-3.5 py-2 flex items-center justify-between text-xs">
            <span className="truncate text-[var(--text-primary)]">
              {editingMsg
                ? `Editing: ${editingMsg.body}`
                : `Replying to ${replyTo?.sender_id === me.id ? 'yourself' : partner.display_name}: ${replyTo?.body || replyTo?.media?.caption || 'Media'}`}
            </span>
            <button
              onClick={() => {
                setReplyTo(null);
                setEditingMsg(null);
                if (editingMsg) setText('');
              }}
            >
              <X className="h-4 w-4 text-white/60" />
            </button>
          </div>
        )}

        <AnimatePresence>
          {actionsOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="glass-strong rounded-3xl p-3 grid grid-cols-4 gap-2 border border-white/15 shadow-glass"
            >
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  navigate('/camera');
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <Camera className="h-4 w-4 text-rose-glow" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <ImagePlus className="h-4 w-4 text-violet-300" />
                <span>Gallery</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWhisperMode((w) => !w);
                  setActionsOpen(false);
                }}
                className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[11px] ${
                  whisperMode ? 'bg-violet-glow/30 border border-violet-glow/45' : 'bg-white/5 hover:bg-white/10'
                }`}
              >
                <EyeOff className="h-4 w-4 text-violet-300" />
                <span>Whisper</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPollOpen((v) => !v);
                  setPickerOpen(false);
                  setActionsOpen(false);
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <BarChart2 className="h-4 w-4 text-rose-soft" />
                <span>Poll</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTtlSec((cur) =>
                    cur === null ? 86400 : cur === 86400 ? 604800 : cur === 604800 ? 2592000 : null
                  );
                }}
                title="Disappearing messages (Off / 24h / 7d / 30d). Note: cannot prevent screenshots."
                className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[11px] ${
                  ttlSec ? 'bg-amber-500/25 border border-amber-400/40 text-amber-200' : 'bg-white/5 hover:bg-white/10'
                }`}
              >
                <Timer className="h-4 w-4 text-amber-300" />
                <span>
                  {ttlSec === 86400 ? '24h' : ttlSec === 604800 ? '7d' : ttlSec === 2592000 ? '30d' : 'Timer Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sendHeartbeat();
                  setStormKey((k) => k + 1);
                  setActionsOpen(false);
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <HeartPulse className="h-4 w-4 text-rose-glow" />
                <span>Heartbeat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sendAndSync({
                    kind: 'song',
                    song: { title: 'Until I Found You', artist: 'Stephen Sanchez' },
                    ttlSec,
                  });
                  setActionsOpen(false);
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <Music className="h-4 w-4 text-emerald-300" />
                <span>Song</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sendAndSync({ kind: 'love_note', body: 'Thinking of you right now' });
                  setStormKey((k) => k + 1);
                  setActionsOpen(false);
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-2xl bg-white/5 hover:bg-white/10 text-[11px]"
              >
                <Sparkles className="h-4 w-4 text-sky-300" />
                <span>Love Note</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {recordingVoice ? (
          <VoiceRecorderBar
            onSend={(url, durationSec, blob) => {
              setRecordingVoice(false);
              const vocId = `voc-${Date.now()}`;
              const clientId = generateMessageUuid();
              const currentReply = replyTo;
              setReplyTo(null);
              const created = sendMessage({
                client_id: clientId,
                kind: 'voice',
                media: { id: vocId, type: 'voice', url, durationSec, isObjectUrl: true },
                reply_to_id: currentReply?.id ?? null,
              });

              if (blob) {
                registerPendingMediaBlob(clientId, blob);
                void (async () => {
                  try {
                    const res = await uploadPrivateMedia({
                      conversationId: activeConversationId,
                      ownerId: me.id,
                      file: blob,
                    });
                    if ('error' in res && UUID_RE.test(activeConversationId)) {
                      patchMessageMedia(clientId, {
                        url,
                        isObjectUrl: true,
                        status: 'failed',
                        lastError: res.error,
                      });
                      return;
                    }
                    clearPendingMediaBlob(clientId);
                    const cloudUrl = 'signedUrl' in res ? res.signedUrl : url;
                    const storagePath = 'storagePath' in res ? res.storagePath : undefined;
                    const voiceOutboxItem = {
                      client_id: clientId,
                      conversation_id: activeConversationId,
                      sender_id: me.id,
                      kind: 'voice' as const,
                      body: null,
                      reply_to_id: created.reply_to_id,
                      expires_at: null,
                      payload: {
                        media: {
                          id: vocId,
                          type: 'voice',
                          url: cloudUrl,
                          ...(storagePath ? { storage_path: storagePath } : {}),
                          durationSec,
                        },
                        ...(created.reply_preview ? { reply_preview: created.reply_preview } : {}),
                      },
                      status: 'pending' as const,
                      attempts: 0,
                      created_at: created.created_at,
                    };
                    const dbRes = await sendOutboxMessageToSupabase(voiceOutboxItem);
                    if (dbRes.ok) {
                      patchMessageMedia(clientId, {
                        url: cloudUrl,
                        storage_path: storagePath,
                        isObjectUrl: !('signedUrl' in res),
                        status: 'sent',
                        lastError: undefined,
                      });
                      presenceRef.current?.broadcastMessage({
                        ...created,
                        media: {
                          id: vocId,
                          type: 'voice',
                          url: cloudUrl,
                          ...(storagePath ? { storage_path: storagePath } : {}),
                          durationSec,
                          isObjectUrl: !('signedUrl' in res),
                        },
                        status: 'sent',
                      });
                      void removeOutboxItem(clientId);
                    } else {
                      await enqueueOutbox(voiceOutboxItem);
                      patchMessageMedia(clientId, {
                        url: cloudUrl,
                        storage_path: storagePath,
                        isObjectUrl: !('signedUrl' in res),
                        status: 'failed',
                        lastError: dbRes.error || 'Voice sync failed',
                      });
                      pushNotification('message', 'Voice sync delayed', dbRes.error || 'Tap Failed on the voice note to retry.', '/chats');
                    }
                  } catch (err) {
                    console.warn('Voice note cloud sync failed:', err);
                    patchMessageMedia(clientId, {
                      url,
                      isObjectUrl: true,
                      status: 'failed',
                      lastError: 'Voice upload failed',
                    });
                  }
                })();
              }
            }}
            onCancel={() => setRecordingVoice(false)}
          />
        ) : (
          <div className="space-y-1">
            {/* Snapchat Peeking Bitmoji (Smoothly floats up when partner is typing) */}
            {(partnerTyping || livePartnerTyping) && (
              <div className="px-1">
                <SnapPeekingAvatar
                  name={partner.display_name}
                  emoji={partner.avatar_emoji}
                  avatarPath={partner.avatar_path}
                  online={partner.online}
                  typing={true}
                  onTap={() => {
                    setStormKey((k) => k + 1);
                    triggerHeartbeatHaptic();
                    playSoftChime('whisper');
                  }}
                />
              </div>
            )}

            <form onSubmit={handleSend} className="min-h-[56px] glass-strong rounded-full px-2 py-1.5 flex items-center gap-1.5 border border-[var(--border-strong)] shadow-sm">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleFileAttach}
              className="hidden"
            />

            {/* Camera Shortcut */}
            <button
              type="button"
              onClick={() => navigate('/camera')}
              title="Open Camera"
              aria-label="Open Camera"
              className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-primary)]/35 text-[var(--accent-primary)] shrink-0 active:scale-95 transition-transform flex items-center justify-center"
            >
              <Camera className="h-4 w-4" />
            </button>

            {/* Quick Gallery Snap */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Send Photo/Video Snap"
              aria-label="Gallery Snap"
              className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ImagePlus className="h-4 w-4" />
            </button>

            {/* Message Input */}
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={handlePaste}
              placeholder={whisperMode ? 'Send a secret whisper...' : 'Send a message... (Paste image or drop file)'}
              className="flex-1 bg-transparent px-2 text-sm outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] min-w-0 border-0"
            />

            {(whisperMode || ttlSec) && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold shrink-0">
                {whisperMode
                  ? 'Whisper'
                  : ttlSec === 86400
                  ? '24h'
                  : ttlSec === 604800
                  ? '7d'
                  : ttlSec === 2592000
                  ? '30d'
                  : `${ttlSec}s`}
              </span>
            )}

            {/* Sticker & GIF picker */}
            <button
              type="button"
              onClick={() => {
                setPickerOpen((v) => !v);
                setActionsOpen(false);
              }}
              aria-label="Stickers, emojis and GIFs"
              className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] flex items-center justify-center shrink-0 transition-colors ${
                pickerOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Smile className="h-4 w-4" />
            </button>

            {/* Romantic Action Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setActionsOpen((v) => !v);
                setPickerOpen(false);
              }}
              aria-label="More romantic actions"
              className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] flex items-center justify-center shrink-0 transition-transform ${
                actionsOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] rotate-45'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Plus className="h-4 w-4" />
            </button>

            {/* Primary Send Button or Voice Mic */}
            {text.trim() || pendingAttachment ? (
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="submit"
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] bg-[var(--accent-primary)] text-white flex items-center justify-center shrink-0 shadow-sm hover:brightness-110 transition-all"
              >
                <Send className="h-4 w-4" />
              </motion.button>
            ) : (
              <button
                type="button"
                onClick={() => setRecordingVoice(true)}
                aria-label="Record voice note"
                className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] surface-sunken text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center justify-center shrink-0 transition-colors"
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
        )}
      </div>
      </div>

      {/* Desktop Split-Pane Thread Inspector */}
      {inspectorOpen && (
        <aside className="hidden xl:flex w-80 shrink-0 flex-col border-l border-[var(--border-subtle)] surface-sunken p-4 space-y-5 overflow-y-auto no-scrollbar">
          <div className="flex items-center gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <AvatarBubble profile={partner} size="md" showOnline />
            <div className="min-w-0">
              <div className="font-serif-love text-xl text-[var(--text-primary)] leading-tight truncate">
                {partner.display_name}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {partner.status_text || (partner.online ? 'Active now' : 'Away')}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
              <Pin className="h-3 w-3 text-[var(--accent-primary)]" /> Pinned Note
            </div>
            {pinnedMessage ? (
              <button
                type="button"
                onClick={() =>
                  document.getElementById(`msg-${pinnedMessage.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
                className="w-full text-left surface-card rounded-xl p-3 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors"
              >
                <p className="line-clamp-3">
                  {pinnedMessage.body || pinnedMessage.media?.caption || 'Pinned media moment'}
                </p>
              </button>
            ) : (
              <div className="surface-card rounded-xl p-3 text-xs text-[var(--text-muted)]">
                Pin an important message in chat to keep it handy here.
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                <ImagePlus className="h-3 w-3 text-[var(--accent-primary)]" /> Shared Media
              </span>
              {sharedMedia.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/gallery')}
                  className="text-[11px] text-[var(--accent-primary)] font-medium hover:underline"
                >
                  All
                </button>
              )}
            </div>
            {sharedMedia.length === 0 ? (
              <div className="surface-card rounded-xl p-3 text-xs text-[var(--text-muted)]">
                Photos &amp; videos shared in this thread appear here.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {sharedMedia.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openMediaViewer(m.id)}
                    className="aspect-square rounded-lg overflow-hidden surface-card hover:opacity-90 transition-opacity"
                  >
                    {m.kind === 'video' ? (
                      <video
                        src={m.media!.url}
                        onError={() => {
                          if (m.media?.storage_path) {
                            void getSignedMediaUrl(m.media.storage_path, true).then((fresh) => {
                              if (fresh) patchMessageMedia(m.id, { url: fresh, isObjectUrl: false });
                            });
                          }
                        }}
                        className="h-full w-full object-cover"
                        muted
                      />
                    ) : (
                      <img
                        src={m.media!.url}
                        alt={m.media?.caption || 'Shared photo'}
                        onError={() => {
                          const sidebarKey = `side-${m.id}`;
                          const lastTry = attemptedRefreshRef.current.get(sidebarKey) ?? 0;
                          if (m.media?.storage_path && Date.now() - lastTry > 20_000) {
                            attemptedRefreshRef.current.set(sidebarKey, Date.now());
                            void getSignedMediaUrl(m.media.storage_path, true).then((fresh) => {
                              if (fresh) patchMessageMedia(m.id, { url: fresh, isObjectUrl: false });
                            });
                          }
                        }}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
              <Timer className="h-3 w-3 text-[var(--accent-primary)]" /> Disappearing Timer
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Off', val: null },
                { label: '24h', val: 86400 },
                { label: '7d', val: 604800 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setTtlSec(opt.val)}
                  className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    ttlSec === opt.val
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'surface-card text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* Snapchat Fullscreen Snap Viewer */}
      <SnapViewModal
        snap={viewingSnap}
        partnerName={partner.display_name}
        partnerEmoji={partner.avatar_emoji}
        onClose={() => setViewingSnap(null)}
        onSaveToMemories={(snap) => {
          if (snap.media) {
            addMemory({
              title: snap.media.caption || 'Saved Snap',
              date: new Date().toISOString().slice(0, 10),
              note: 'Saved from private snap',
              image_url: snap.media.url,
              storage_path: snap.media.storage_path ?? null,
              favorite: true,
            });
            toggleSaveInChat(snap.id);
            pushNotification('photo', 'Saved to Memories', 'Snap added to your shared gallery.');
          }
        }}
        onDoubleTapHeart={(snapId) => {
          toggleReaction(snapId, '❤️');
          setFloatingHeartKey((k) => k + 1);
        }}
      />

      {/* Snapchat Streak Toast */}
      <AnimatePresence>
        {streakToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.9 }}
            className="fixed top-16 inset-x-4 mx-auto max-w-xs z-50 p-3.5 rounded-[16px] bg-[var(--surface-elevated)] border border-amber-500/40 shadow-[var(--card-shadow)] text-center pointer-events-none"
          >
            <div className="flex items-center justify-center gap-1.5 text-[var(--semantic-warning)] font-semibold text-sm mb-1">
              <Flame className="h-4 w-4 fill-current" />
              <span>{streakCount} Day Streak</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              You &amp; {partner.display_name} have kept your private streak alive.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <LoveStormOverlay burstKey={stormKey} />
    </div>
  );
}
