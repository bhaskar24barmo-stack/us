import { create } from 'zustand';
import {
  CONVERSATION_ID,
  DEMO_CALLS,
  DEMO_COUPLE_WORLD,
  DEMO_MESSAGES,
  DEMO_NOTIFICATIONS,
  DEMO_PROFILES,
} from '@/data/demoData';
import { playMicroSound } from '@/services/haptics';
import { broadcastCallSignal, prewarmAudioPlayback } from '@/services/callSignaling';
import {
  dispatchPartnerPush,
  playSoftChime,
  triggerBrowserNotification,
  triggerDeviceNotification,
  triggerHeartbeatHaptic,
} from '@/services/notifications';
import { syncExternalSurfaces } from '@/services/externalSync';
import { applyThemeToDocument } from '@/design-system/tokens';
import {
  consumePendingJoinCode,
  createInviteExpiry,
  extractPairCodeFromInput,
  isValidPairCode,
} from '@/lib/pairing';
import {
  createSharedMemoryRemote,
  deleteRemoteMessage,
  editRemoteMessage,
  fetchConversationMessages,
  fetchSharedMemoriesRemote,
  generateMessageUuid,
  invokeMessageInteraction,
  markConversationReadRpc,
  sendOutboxMessageToSupabase,
  toggleFavoriteMemoryRemote,
  toggleMessagePinRpc,
  toggleRemoteReaction,
} from '@/services/chatSync';
import {
  fetchServerConnectionState,
  syncCoupleStartedOnToServer,
  syncProfilePatchToServer,
  UUID_RE,
} from '@/services/connectionEngine';
import {
  invokeApprovePairRequest,
  invokeCreatePairInvite,
  invokeDeclinePairRequest,
  invokeJoinPairInvite,
  invokeLeaveCouple,
} from '@/services/pairingFlow';
import { generatePairCode } from '@/services/presence';
import { subscribeOutbox, retryOutboxItem, enqueueOutbox, flushOutbox } from '@/features/chat/outbox';
import {
  clearPendingMediaBlob,
  consumePendingMediaBlob,
  getSignedMediaUrl,
  uploadPrivateMedia,
} from '@/services/mediaStorage';
import type {
  AppNotification,
  AppSettings,
  Call,
  CallKind,
  ConnectionStatus,
  CoupleWorldState,
  LoveLetter,
  MediaAttachment,
  MemoryItem,
  Message,
  MessageKind,
  MessagePoll,
  NotificationKind,
  NotificationPrefs,
  PartnerConnectionRequest,
  Profile,
  UserRole,
} from '@/types/models';

const STORAGE_KEY = 'onlyus.v5';

let inFlightHydrate: Promise<void> | null = null;
let lastHydrateAt = 0;
let inFlightSync: Promise<void> | null = null;
let lastSyncAt = 0;
let lastSyncedConvId = '';

export interface ActiveCallSession {
  id: string;
  kind: CallKind;
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'active' | 'missed' | 'ended';
  minimized: boolean;
  startedAt: number | null;
  simulated: boolean;
  forceP2P?: boolean;
}

export interface InAppToast {
  id: string;
  title: string;
  body: string;
  kind: NotificationKind;
}

interface PersistedSlice {
  currentUserRole: UserRole | null;
  onboarded: boolean;
  coupleId: string | null;
  pairCode: string;
  conversationId: string;
  connectionStatus: ConnectionStatus;
  inviteExpiresAt: string | null;
  pendingRequest: PartnerConnectionRequest | null;
  profiles: Record<UserRole, Profile>;
  messages: Message[];
  calls: Call[];
  notifications: AppNotification[];
  notifPrefs: NotificationPrefs;
  favoriteStickers: string[];
  recentStickers: string[];
  world: CoupleWorldState;
  settings: AppSettings;
}

const DEFAULT_PREFS: NotificationPrefs = {
  sound: true,
  browserPush: false,
  quietHoursEnabled: false,
  quietStart: '23:00',
  quietEnd: '07:00',
  showPreview: true,
};

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'dark',
  chatTheme: 'midnight-rose',
  wallpaper: 'constellation',
  frameStyle: 'luminous',
  soundEffects: true,
  readReceipts: true,
  typingIndicators: true,
  reducedMotionOverride: false,
};

function loadInitial(): PersistedSlice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedSlice>;
      const loadedProfiles = parsed.profiles ?? DEMO_PROFILES;
      const resolvedProfiles: Record<UserRole, Profile> = {
        me: {
          ...DEMO_PROFILES.me,
          ...loadedProfiles.me,
          avatar_path: loadedProfiles.me?.avatar_path ?? null,
        },
        partner: {
          ...DEMO_PROFILES.partner,
          ...loadedProfiles.partner,
          avatar_path: loadedProfiles.partner?.avatar_path ?? null,
        },
      };

      const resolvedPair = typeof parsed.pairCode === 'string' && isValidPairCode(parsed.pairCode) ? parsed.pairCode : '';
      const resolvedConvId = parsed.conversationId ?? (resolvedPair ? `conv-${resolvedPair.toLowerCase()}` : CONVERSATION_ID);
      const resolvedConnStatus: ConnectionStatus =
        parsed.connectionStatus ?? (resolvedPair ? 'connected' : 'unpaired');

      return {
        currentUserRole: parsed.currentUserRole ?? null,
        onboarded: parsed.onboarded ?? false,
        coupleId: parsed.coupleId ?? null,
        pairCode: resolvedPair,
        conversationId: resolvedConvId,
        connectionStatus: resolvedConnStatus,
        inviteExpiresAt: parsed.inviteExpiresAt ?? null,
        pendingRequest: parsed.pendingRequest ?? null,
        profiles: resolvedProfiles,
        messages: parsed.messages ?? DEMO_MESSAGES,
        calls: parsed.calls ?? DEMO_CALLS,
        notifications: parsed.notifications ?? DEMO_NOTIFICATIONS,
        notifPrefs: { ...DEFAULT_PREFS, ...parsed.notifPrefs },
        favoriteStickers: parsed.favoriteStickers ?? ['stk-love-1', 'stk-kiss-1', 'stk-hrt-1'],
        recentStickers: parsed.recentStickers ?? ['stk-kiss-1', 'stk-love-1'],
        world: parsed.world ?? DEMO_COUPLE_WORLD,
        settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
      };
    }
  } catch {
    // Fallback to defaults
  }
  return {
    currentUserRole: null,
    onboarded: false,
    coupleId: null,
    pairCode: '',
    conversationId: CONVERSATION_ID,
    connectionStatus: 'unpaired',
    inviteExpiresAt: null,
    pendingRequest: null,
    profiles: DEMO_PROFILES,
    messages: DEMO_MESSAGES,
    calls: DEMO_CALLS,
    notifications: DEMO_NOTIFICATIONS,
    notifPrefs: DEFAULT_PREFS,
    favoriteStickers: ['stk-love-1', 'stk-kiss-1', 'stk-hrt-1'],
    recentStickers: ['stk-kiss-1', 'stk-love-1'],
    world: DEMO_COUPLE_WORLD,
    settings: DEFAULT_SETTINGS,
  };
}

function persist(slice: PersistedSlice) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // Ignore quota errors on large object URLs
  }
}

export interface AppStore extends PersistedSlice {
  partnerTyping: boolean;
  activeCall: ActiveCallSession | null;
  toasts: InAppToast[];
  viewerMessageId: string | null;
  celebrationTrigger: number;

  // Auth & Profiles
  signInAsRole: (role: UserRole) => void;
  completeOnboarding: () => void;
  signOutDemo: () => void;
  setPairCode: (code: string) => void;
  setConversationId: (id: string) => void;
  hydrateConnectionFromServer: (force?: boolean) => Promise<void>;
  generatePairingInvite: () => Promise<{ code: string; expiresAt: string; error?: string }>;
  sendConnectionRequest: (rawInput: string) => Promise<{
    ok: boolean;
    code?: string;
    status?: 'request_sent' | 'connected';
    requestId?: string;
    error?: string;
  }>;
  receiveConnectionRequest: (req: PartnerConnectionRequest) => void;
  approveConnectionRequest: (partnerPatch?: Partial<Profile>) => Promise<{ ok: boolean; error?: string }>;
  declineConnectionRequest: () => Promise<void>;
  disconnectCouple: () => void;
  updateProfile: (role: UserRole, patch: Partial<Profile>) => void;
  receiveLiveMessage: (msg: Message) => void;
  receiveReactionEvent: (
    eventType: 'INSERT' | 'DELETE',
    reaction: { message_id: string; user_id: string; emoji: string; created_at?: string }
  ) => void;
  patchMessageMedia: (
    clientOrId: string,
    patch: { url: string; storage_path?: string; isObjectUrl?: boolean; status?: Message['status']; lastError?: string }
  ) => void;
  syncRemoteMessages: () => Promise<void>;

  // Chat
  sendMessage: (payload: {
    client_id?: string;
    kind: MessageKind;
    body?: string | null;
    media?: MediaAttachment | null;
    sticker_id?: string | null;
    gif_id?: string | null;
    gif_url?: string | null;
    gif_title?: string | null;
    poll?: MessagePoll | null;
    song?: { title: string; artist: string } | null;
    revealed?: boolean;
    reply_to_id?: string | null;
    ttlSec?: number | null;
  }) => Message;
  votePoll: (messageId: string, optionId: string) => void;
  revealWhisper: (messageId: string) => void;
  setMyVibe: (vibe: string) => void;
  purgeExpiredMessages: () => void;
  sendHeartbeat: () => void;
  editMessage: (id: string, body: string) => void;
  deleteMessage: (id: string) => void;
  retryOutboxMessage: (clientId: string) => Promise<void>;
  toggleReaction: (messageId: string, emoji: string) => void;
  togglePin: (messageId: string) => void;
  toggleSaveInChat: (messageId: string) => void;
  markSnapViewed: (messageId: string) => void;
  markAllRead: () => void;
  simulatePartnerReply: (customText?: string) => void;
  simulatePartnerSticker: () => void;

  // Media Viewer
  openMediaViewer: (messageId: string) => void;
  closeMediaViewer: () => void;

  // Calls
  startCall: (kind: CallKind) => void;
  simulateIncomingCall: (kind: CallKind) => void;
  acceptCall: () => void;
  declineCall: () => void;
  endCall: () => void;
  toggleMinimizeCall: (minimized?: boolean) => void;

  // Notifications
  pushNotification: (kind: NotificationKind, title: string, body: string, action_route?: string) => void;
  markNotifRead: (id: string) => void;
  markAllNotifsRead: () => void;
  clearAllNotifications: () => void;
  updateNotifPrefs: (patch: Partial<NotificationPrefs>) => void;
  dismissToast: (id: string) => void;

  // Stickers
  toggleFavoriteSticker: (id: string) => void;
  recordRecentSticker: (id: string) => void;

  // Couple World
  updateWorld: (patch: Partial<CoupleWorldState>) => void;
  addMemory: (item: Omit<MemoryItem, 'id' | 'created_by'>) => void;
  toggleFavoriteMemory: (id: string) => void;
  addLoveLetter: (title: string, body: string, mood: string) => void;
  celebrateStreak: () => void;

  // Settings
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetDemoData: () => void;
}

const PARTNER_REPLIES = [
  'Miss you already 🥺💜',
  'Wait that actually made me smile so much ✨',
  'Sending you the biggest hug right now 🫂❤️',
  'Can’t wait to see you tonight 🌙',
  'You’re literally my favorite person ever 💖',
  'Hold on, I’m still thinking about what you said earlier 🙈💘',
  'Stealing your hoodie the second I see you 🥰',
  'Just heard our song and immediately thought of you 🎶✨',
  'You + me + late night snacks = perfection 🍿💜',
  'Counting down the hours until we call 📞💫',
  'Okay but why are you so cute though 🥹❤️',
  'Saving this moment in my heart forever 💌',
  'Do you know how much I adore you? 🌹',
  'On my way to give you a thousand forehead kisses 😘',
  'Even on busy days, talking to you resets everything ☀️',
  'Forever isn’t even long enough with you ♾️💖',
];

export const useAppStore = create<AppStore>((set, get) => {
  const initial = loadInitial();
  applyThemeToDocument(initial.settings.themeMode, initial.settings.chatTheme, initial.settings.frameStyle);

  const sync = (next: Partial<PersistedSlice>) => {
    const s = get();
    const merged: PersistedSlice = {
      currentUserRole: next.currentUserRole !== undefined ? next.currentUserRole : s.currentUserRole,
      onboarded: next.onboarded !== undefined ? next.onboarded : s.onboarded,
      coupleId: next.coupleId !== undefined ? next.coupleId : s.coupleId,
      pairCode: next.pairCode !== undefined ? next.pairCode : s.pairCode,
      conversationId: next.conversationId !== undefined ? next.conversationId : s.conversationId,
      connectionStatus: next.connectionStatus !== undefined ? next.connectionStatus : s.connectionStatus,
      inviteExpiresAt: next.inviteExpiresAt !== undefined ? next.inviteExpiresAt : s.inviteExpiresAt,
      pendingRequest: next.pendingRequest !== undefined ? next.pendingRequest : s.pendingRequest,
      profiles: next.profiles ?? s.profiles,
      messages: next.messages ?? s.messages,
      calls: next.calls ?? s.calls,
      notifications: next.notifications ?? s.notifications,
      notifPrefs: next.notifPrefs ?? s.notifPrefs,
      favoriteStickers: next.favoriteStickers ?? s.favoriteStickers,
      recentStickers: next.recentStickers ?? s.recentStickers,
      world: next.world ?? s.world,
      settings: next.settings ?? s.settings,
    };
    persist(merged);
    const activeRole = merged.currentUserRole ?? 'me';
    const partnerProfile = merged.profiles[activeRole === 'me' ? 'partner' : 'me'];
    void syncExternalSurfaces({
      anniversaryDate: merged.world.anniversaryDate,
      partnerName: partnerProfile.display_name,
      partnerMood: partnerProfile.status_text || 'Connected',
      streakDays: merged.world.streakDays,
      pairCode: merged.pairCode,
      connectionStatus: merged.connectionStatus,
    });
  };

  subscribeOutbox((clientId, status, error) => {
    const msgs = get().messages.map((m) =>
      m.client_id === clientId
        ? {
            ...m,
            status,
            lastError: error,
            delivered_at: status === 'sent' && !m.delivered_at ? new Date().toISOString() : m.delivered_at,
          }
        : m
    );
    set({ messages: msgs });
    sync({ messages: msgs });
  });

  return {
    ...initial,
    partnerTyping: false,
    activeCall: null,
    toasts: [],
    viewerMessageId: null,
    celebrationTrigger: 0,

    signInAsRole(role) {
      set({ currentUserRole: role });
      sync({ currentUserRole: role });
    },

    completeOnboarding() {
      set({ onboarded: true });
      sync({ onboarded: true });
    },

    signOutDemo() {
      set({ currentUserRole: null, activeCall: null });
      sync({ currentUserRole: null });
    },

    setPairCode(code) {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return;
      const convId = `conv-${normalized.toLowerCase()}`;
      set({ pairCode: normalized, conversationId: convId, connectionStatus: 'connected', pendingRequest: null });
      sync({ pairCode: normalized, conversationId: convId, connectionStatus: 'connected', pendingRequest: null });
    },

    setConversationId(id) {
      set({ conversationId: id });
      sync({ conversationId: id });
    },

    async hydrateConnectionFromServer(force = false) {
      const now = Date.now();
      if (inFlightHydrate) return inFlightHydrate;
      if (!force && now - lastHydrateAt < 2500) return;

      inFlightHydrate = (async () => {
        try {
          const server = await fetchServerConnectionState();
          if (!server || !server.authenticated) return;
          lastHydrateAt = Date.now();

          const s = get();
          const role = s.currentUserRole ?? 'me';
          const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
          const nextProfiles = { ...s.profiles };

          if (server.me) {
            const currentMe = nextProfiles[role];
            const serverName = server.me.display_name;
            const resolvedName =
              serverName && serverName !== 'You'
                ? serverName
                : currentMe.display_name;
            nextProfiles[role] = {
              ...currentMe,
              id: server.me.id || server.user_id || currentMe.id,
              display_name: resolvedName,
              nickname: server.me.nickname ?? currentMe.nickname,
              avatar_path: server.me.avatar_path !== undefined ? server.me.avatar_path : currentMe.avatar_path,
              avatar_emoji: server.me.avatar_emoji || currentMe.avatar_emoji,
              bio: server.me.bio ?? currentMe.bio,
              status_text: server.me.status_text ?? currentMe.status_text,
              accent_color: server.me.accent_color || currentMe.accent_color,
              birthday: server.me.birthday ?? currentMe.birthday,
              aura_ring: (server.me.aura_ring as Profile['aura_ring']) || currentMe.aura_ring,
            };
          }

          let nextCoupleId: string | null = null;
          let nextConvId = CONVERSATION_ID;
          let nextPairCode = '';
          let nextStatus: ConnectionStatus = 'unpaired';
          let nextPending: PartnerConnectionRequest | null = null;
          let nextExpiresAt: string | null = server.invite_expires_at ?? null;
          let nextWorld = s.world;

          if (server.couple) {
            nextCoupleId = server.couple.id;
            nextConvId = server.couple.conversation_id || server.couple.id;
            nextPairCode = server.couple.pair_code || s.pairCode || '';
            if (server.couple.started_on) {
              nextWorld = { ...nextWorld, anniversaryDate: server.couple.started_on };
            }

            if (server.couple.member_count >= 2 || server.couple.status === 'connected') {
              nextStatus = 'connected';
              nextExpiresAt = null;
              if (server.partner) {
                nextProfiles[partnerRole] = {
                  ...nextProfiles[partnerRole],
                  id: server.partner.id,
                  role: partnerRole,
                  display_name: server.partner.display_name || nextProfiles[partnerRole].display_name,
                  nickname: server.partner.nickname || '',
                  avatar_path: server.partner.avatar_path,
                  avatar_emoji: server.partner.avatar_emoji || '🌸',
                  bio: server.partner.bio || '',
                  status_text: server.partner.status_text || 'Connected',
                  accent_color: server.partner.accent_color || '#8b5cf6',
                  birthday: server.partner.birthday || '',
                  aura_ring: server.partner.aura_ring || 'heartbeat',
                  online: Boolean(server.partner.online),
                  last_seen: server.partner.last_seen || new Date().toISOString(),
                };
              }
            } else if (server.incoming_request) {
              nextStatus = 'approval_pending';
              nextPending = {
                id: server.incoming_request.id,
                coupleId: server.incoming_request.couple_id,
                requesterId: server.incoming_request.requester_id,
                code: server.incoming_request.code || nextPairCode,
                fromName: server.incoming_request.fromName,
                fromAvatar: server.incoming_request.fromAvatar ?? null,
                fromEmoji: server.incoming_request.fromEmoji || '💖',
                fromBio: server.incoming_request.fromBio ?? '',
                requestedAt: server.incoming_request.requestedAt,
              };
            } else if (server.outgoing_request) {
              nextStatus = 'request_sent';
            } else if (nextPairCode || server.invite_expires_at) {
              nextStatus = 'invite_ready';
            }
          } else if (server.outgoing_request) {
            nextStatus = 'request_sent';
            nextCoupleId = server.outgoing_request.couple_id;
            nextPairCode = s.pairCode;
          }

          const justConnected = s.connectionStatus !== 'connected' && nextStatus === 'connected';
          const gotNewIncoming =
            nextStatus === 'approval_pending' &&
            nextPending &&
            s.pendingRequest?.id !== nextPending.id;

          set({
            coupleId: nextCoupleId,
            conversationId: nextConvId,
            pairCode: nextPairCode,
            connectionStatus: nextStatus,
            inviteExpiresAt: nextExpiresAt,
            pendingRequest: nextPending,
            profiles: nextProfiles,
            world: nextWorld,
            ...(justConnected ? { celebrationTrigger: s.celebrationTrigger + 1 } : {}),
          });
          sync({
            coupleId: nextCoupleId,
            conversationId: nextConvId,
            pairCode: nextPairCode,
            connectionStatus: nextStatus,
            inviteExpiresAt: nextExpiresAt,
            pendingRequest: nextPending,
            profiles: nextProfiles,
            world: nextWorld,
          });

          if (gotNewIncoming && nextPending) {
            get().pushNotification(
              'love_note',
              'Partner connection request',
              `${nextPending.fromName} wants to link spaces with you`,
              '/us'
            );
            void triggerDeviceNotification(
              'Partner connection request 💕',
              `${nextPending.fromName} wants to link spaces with you`,
              { route: '/us', channelId: 'onlyus-pairing' }
            );
            playSoftChime('harp');
            void triggerHeartbeatHaptic();
          }

          if (nextStatus === 'unpaired') {
            const pendingJoin = consumePendingJoinCode();
            if (pendingJoin) {
              setTimeout(() => {
                void get().sendConnectionRequest(pendingJoin);
              }, 0);
            }
          }

          if (nextStatus === 'connected' && (justConnected || lastSyncedConvId !== nextConvId)) {
            void get().syncRemoteMessages();
          }
        } finally {
          inFlightHydrate = null;
        }
      })();

      return inFlightHydrate;
    },

    async generatePairingInvite() {
      const remote = await invokeCreatePairInvite();
      if (!remote.ok && !remote.unauthenticated) {
        return {
          code: get().pairCode,
          expiresAt: get().inviteExpiresAt ?? createInviteExpiry(),
          error: remote.error ?? 'Could not reach pairing server. Check your connection and try again.',
        };
      }
      const code = remote.ok && remote.code ? remote.code : generatePairCode();
      const expiresAt = remote.expiresAt ?? createInviteExpiry();
      const coupleId = remote.coupleId ?? get().coupleId;
      const convId = remote.conversationId || remote.coupleId || `conv-${code.toLowerCase()}`;
      const status: ConnectionStatus = remote.alreadyPaired ? 'connected' : 'invite_ready';
      set({
        coupleId,
        pairCode: code,
        conversationId: convId,
        connectionStatus: status,
        inviteExpiresAt: expiresAt,
        pendingRequest: null,
      });
      sync({
        coupleId,
        pairCode: code,
        conversationId: convId,
        connectionStatus: status,
        inviteExpiresAt: expiresAt,
        pendingRequest: null,
      });
      if (remote.ok) {
        void get().hydrateConnectionFromServer();
      }
      return { code, expiresAt };
    },

    async sendConnectionRequest(rawInput) {
      const extracted = extractPairCodeFromInput(rawInput);
      if (!extracted) {
        return { ok: false, error: 'Enter a valid 6-character code or scan an ONLYUS QR invite.' };
      }
      const remote = await invokeJoinPairInvite(extracted);
      if (!remote.ok) {
        return { ok: false, error: remote.error ?? 'Could not reach invite code.' };
      }
      const nextStatus: ConnectionStatus = remote.status === 'connected' ? 'connected' : 'request_sent';
      const nextCoupleId = remote.coupleId ?? get().coupleId;
      const nextConvId = remote.conversationId || (nextStatus === 'connected' ? remote.coupleId : undefined) || get().conversationId;

      const role = get().currentUserRole ?? 'me';
      const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
      const nextProfiles = { ...get().profiles };
      if (remote.hostName) {
        nextProfiles[partnerRole] = {
          ...nextProfiles[partnerRole],
          display_name: remote.hostName,
          avatar_path: remote.hostAvatar !== undefined ? remote.hostAvatar : nextProfiles[partnerRole].avatar_path,
          avatar_emoji: remote.hostEmoji || nextProfiles[partnerRole].avatar_emoji,
        };
      }

      set({
        coupleId: nextCoupleId,
        pairCode: extracted,
        conversationId: nextConvId,
        connectionStatus: nextStatus,
        pendingRequest: null,
        profiles: nextProfiles,
      });
      sync({
        coupleId: nextCoupleId,
        pairCode: extracted,
        conversationId: nextConvId,
        connectionStatus: nextStatus,
        pendingRequest: null,
        profiles: nextProfiles,
      });
      if (!remote.unauthenticated) {
        if (nextStatus === 'request_sent' && nextCoupleId) {
          void dispatchPartnerPush({
            coupleId: nextCoupleId,
            kind: 'pair_request',
            title: 'Partner Connection Request 💕',
            body: `${get().profiles[role].display_name} wants to connect with you`,
            route: '/us',
          });
        }
        void get().hydrateConnectionFromServer(true);
      }
      return { ok: true, code: extracted, status: nextStatus, requestId: remote.requestId };
    },

    receiveConnectionRequest(req) {
      set({
        pairCode: req.code || get().pairCode,
        connectionStatus: 'approval_pending',
        pendingRequest: req,
      });
      sync({
        pairCode: req.code || get().pairCode,
        connectionStatus: 'approval_pending',
        pendingRequest: req,
      });
      get().pushNotification(
        'love_note',
        'Partner connection request',
        `${req.fromName} wants to link spaces with you`,
        '/us'
      );
      void triggerDeviceNotification('Partner connection request 💕', `${req.fromName} wants to link spaces with you`, {
        route: '/us',
        channelId: 'onlyus-pairing',
      });
      playSoftChime('harp');
      void triggerHeartbeatHaptic();
    },

    async approveConnectionRequest(partnerPatch) {
      const req = get().pendingRequest;
      if (req?.id && UUID_RE.test(req.id)) {
        const res = await invokeApprovePairRequest(req.id);
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'Could not approve request.' };
        }
      }

      const role = get().currentUserRole ?? 'me';
      const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
      const nextPartner: Profile = {
        ...get().profiles[partnerRole],
        ...(req
          ? {
              id: req.requesterId || get().profiles[partnerRole].id,
              display_name: req.fromName || get().profiles[partnerRole].display_name,
              avatar_path: req.fromAvatar !== undefined ? req.fromAvatar : get().profiles[partnerRole].avatar_path,
              avatar_emoji: req.fromEmoji || get().profiles[partnerRole].avatar_emoji,
              bio: req.fromBio || get().profiles[partnerRole].bio,
            }
          : {}),
        ...partnerPatch,
        online: true,
        last_seen: new Date().toISOString(),
      };
      const profiles = { ...get().profiles, [partnerRole]: nextPartner };
      set({
        profiles,
        connectionStatus: 'connected',
        pendingRequest: null,
        celebrationTrigger: get().celebrationTrigger + 1,
      });
      sync({
        profiles,
        connectionStatus: 'connected',
        pendingRequest: null,
      });
      playSoftChime('harp');
      void triggerHeartbeatHaptic();
      void get().hydrateConnectionFromServer();
      void dispatchPartnerPush({
        coupleId: get().coupleId || get().conversationId,
        kind: 'pair_approved',
        title: 'Characters Linked 💕',
        body: `${get().profiles[role].display_name} approved your connection`,
        route: '/us',
      });
      return { ok: true };
    },

    async declineConnectionRequest() {
      const req = get().pendingRequest;
      if (req?.id && UUID_RE.test(req.id)) {
        await invokeDeclinePairRequest(req.id);
      }
      const nextStatus: ConnectionStatus = get().pairCode ? 'invite_ready' : 'unpaired';
      set({ connectionStatus: nextStatus, pendingRequest: null });
      sync({ connectionStatus: nextStatus, pendingRequest: null });
      void get().hydrateConnectionFromServer();
    },

    disconnectCouple() {
      void invokeLeaveCouple();
      const role = get().currentUserRole ?? 'me';
      const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
      const profiles = { ...get().profiles, [partnerRole]: DEMO_PROFILES[partnerRole] };
      set({
        coupleId: null,
        pairCode: '',
        conversationId: CONVERSATION_ID,
        connectionStatus: 'unpaired',
        inviteExpiresAt: null,
        pendingRequest: null,
        profiles,
      });
      sync({
        coupleId: null,
        pairCode: '',
        conversationId: CONVERSATION_ID,
        connectionStatus: 'unpaired',
        inviteExpiresAt: null,
        pendingRequest: null,
        profiles,
      });
    },

    receiveLiveMessage(msg) {
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const partner = get().profiles[role === 'me' ? 'partner' : 'me'];
      const current = get().messages;
      const existingIdx = current.findIndex(
        (m) => m.id === msg.id || (m.client_id && msg.client_id && m.client_id === msg.client_id)
      );

      if (existingIdx >= 0) {
        const merged = current.map((m, i) =>
          i === existingIdx
            ? {
                ...m,
                ...msg,
                reactions: msg.reactions.length > 0 ? msg.reactions : m.reactions,
                reply_preview: msg.reply_preview ?? m.reply_preview,
                status: msg.status ?? m.status ?? 'sent',
              }
            : m
        );
        set({ messages: merged });
        sync({ messages: merged });
        return;
      }

      const messages = [...current, { ...msg, status: msg.status ?? 'sent' }].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      set({ messages });
      sync({ messages });

      if (msg.sender_id === myId) return;

      const preview =
        msg.kind === 'gif'
          ? 'Sent a GIF 🎞️'
          : msg.kind === 'sticker'
          ? 'Sent a sticker ✨'
          : msg.kind === 'whisper'
          ? 'Sent a Secret Whisper 🤫'
          : msg.kind === 'image'
          ? 'Sent a Snap 📸'
          : msg.kind === 'video'
          ? 'Sent a Video Snap 🎥'
          : msg.kind === 'voice'
          ? 'Sent a Voice Note 🎙️'
          : msg.body || 'Sent a sweet note';

      const inActiveChat =
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        typeof window !== 'undefined' &&
        window.location.pathname === '/chats';

      if (!inActiveChat) {
        void triggerDeviceNotification(`${partner.display_name} 💖`, preview, {
          route: '/chats',
          channelId: 'onlyus-alerts',
          group: 'onlyus-chat',
        });
      }
      void triggerHeartbeatHaptic();
      playSoftChime(msg.kind === 'whisper' ? 'whisper' : 'receive');

      get().pushNotification('message', partner.display_name, preview, '/chats');
    },

    receiveReactionEvent(eventType, reaction) {
      if (!reaction.message_id || !reaction.user_id || !reaction.emoji) return;
      const current = get().messages;
      let changed = false;
      const messages = current.map((m) => {
        if (m.id !== reaction.message_id && m.client_id !== reaction.message_id) return m;
        changed = true;
        if (eventType === 'DELETE') {
          return {
            ...m,
            reactions: m.reactions.filter(
              (r) => !(r.user_id === reaction.user_id && r.emoji === reaction.emoji)
            ),
          };
        }
        const exists = m.reactions.some(
          (r) => r.user_id === reaction.user_id && r.emoji === reaction.emoji
        );
        if (exists) return m;
        return {
          ...m,
          reactions: [
            ...m.reactions,
            {
              emoji: reaction.emoji,
              user_id: reaction.user_id,
              created_at: reaction.created_at || new Date().toISOString(),
            },
          ],
        };
      });
      if (changed) {
        set({ messages });
        sync({ messages });
      }
    },

    patchMessageMedia(clientOrId, patch) {
      let changed = false;
      const messages = get().messages.map((m) => {
        if (m.id !== clientOrId && m.client_id !== clientOrId) return m;
        changed = true;
        return {
          ...m,
          media: m.media
            ? {
                ...m.media,
                url: patch.url,
                ...(patch.storage_path ? { storage_path: patch.storage_path } : {}),
                isObjectUrl: patch.isObjectUrl ?? m.media.isObjectUrl,
              }
            : m.media,
          ...(patch.status ? { status: patch.status } : {}),
          ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
        };
      });
      if (changed) {
        set({ messages });
        sync({ messages });
      }
    },

    async syncRemoteMessages() {
      const activeConvId = get().conversationId;
      if (!UUID_RE.test(activeConvId)) return;
      if (inFlightSync) return inFlightSync;
      if (lastSyncedConvId === activeConvId && Date.now() - lastSyncAt < 2500) return;

      inFlightSync = (async () => {
        try {
          const [remote, remoteMemories] = await Promise.all([
            fetchConversationMessages(activeConvId, 80),
            fetchSharedMemoriesRemote(activeConvId),
          ]);
          lastSyncedConvId = activeConvId;
          lastSyncAt = Date.now();
          if (remote && remote.length > 0) {
            const local = get().messages;
            const mergedMap = new Map<string, Message>();
            local.forEach((m) => mergedMap.set(m.client_id || m.id, m));
            remote.forEach((m) => {
              const key = m.client_id || m.id;
              const existing = mergedMap.get(key);
              mergedMap.set(key, {
                ...existing,
                ...m,
                reactions: m.reactions.length > 0 ? m.reactions : existing?.reactions ?? [],
                reply_preview: m.reply_preview ?? existing?.reply_preview,
                status: 'sent',
              });
            });
            const merged = Array.from(mergedMap.values()).sort(
              (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
            set({ messages: merged });
            sync({ messages: merged });
          }
          if (remoteMemories !== null) {
            const curWorld = get().world;
            const localUnsynced = curWorld.memories.filter(
              (m) => !UUID_RE.test(m.id) && !remoteMemories.some((r) => r.id === m.id)
            );
            const mergedMemories = [...remoteMemories, ...localUnsynced].sort((a, b) =>
              b.date.localeCompare(a.date)
            );
            const world = { ...curWorld, memories: mergedMemories };
            set({ world });
            sync({ world });
          }
        } catch (err) {
          console.warn('Failed to sync remote messages:', err);
        } finally {
          inFlightSync = null;
        }
      })();

      return inFlightSync;
    },

    updateProfile(role, patch) {
      const prevProfile = get().profiles[role];
      const nextProfile = { ...prevProfile, ...patch };
      const profiles = {
        ...get().profiles,
        [role]: nextProfile,
      };
      set({ profiles });
      sync({ profiles });

      const activeRole = get().currentUserRole ?? 'me';
      const hasRemoteChange =
        patch.display_name !== undefined ||
        patch.nickname !== undefined ||
        patch.avatar_path !== undefined ||
        patch.avatar_emoji !== undefined ||
        patch.bio !== undefined ||
        patch.status_text !== undefined ||
        patch.accent_color !== undefined ||
        patch.birthday !== undefined ||
        patch.aura_ring !== undefined ||
        patch.online !== undefined;
      if (role === activeRole && UUID_RE.test(nextProfile.id) && hasRemoteChange) {
        void syncProfilePatchToServer(nextProfile.id, patch);
      }
    },

    sendMessage({
      client_id,
      kind,
      body = null,
      media = null,
      sticker_id = null,
      gif_id = null,
      gif_url = null,
      gif_title = null,
      poll = null,
      song = null,
      revealed = false,
      reply_to_id = null,
      ttlSec = null,
    }) {
      const role = get().currentUserRole ?? 'me';
      const sender = get().profiles[role];
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      const resolvedClientId =
        client_id && UUID_RE.test(client_id) ? client_id : generateMessageUuid();
      const repliedTarget = reply_to_id
        ? get().messages.find((m) => m.id === reply_to_id || m.client_id === reply_to_id)
        : null;
      const replyPreview = repliedTarget
        ? {
            id: repliedTarget.id,
            sender_id: repliedTarget.sender_id,
            kind: repliedTarget.kind,
            body: repliedTarget.body || repliedTarget.media?.caption || null,
          }
        : null;
      const msg: Message = {
        id: resolvedClientId,
        conversation_id: get().conversationId || (get().pairCode ? `conv-${get().pairCode.toLowerCase()}` : CONVERSATION_ID),
        sender_id: sender.id,
        client_id: resolvedClientId,
        kind,
        body,
        media,
        sticker_id,
        gif_id,
        gif_url,
        gif_title,
        poll,
        song,
        revealed,
        reply_to_id: repliedTarget ? repliedTarget.id : reply_to_id,
        reply_preview: replyPreview,
        reactions: [],
        edited_at: null,
        deleted_at: null,
        pinned_at: null,
        delivered_at: isOffline ? null : now,
        read_at: null,
        status: isOffline ? 'queued' : 'sending',
        expires_at: ttlSec ? new Date(nowMs + ttlSec * 1000).toISOString() : null,
        created_at: now,
      };
      const messages = [...get().messages, msg];
      set({ messages });
      sync({ messages });
      playMicroSound('send', get().settings.soundEffects);

      if (sticker_id) get().recordRecentSticker(sticker_id);

      if (!isOffline) {
        const pushPreview =
          kind === 'gif'
            ? 'Sent a GIF'
            : kind === 'sticker'
            ? 'Sent a sticker'
            : kind === 'whisper'
            ? 'Sent a secret whisper'
            : kind === 'image'
            ? 'Sent a photo snap'
            : kind === 'video'
            ? 'Sent a video snap'
            : kind === 'voice'
            ? 'Sent a voice note'
            : body || 'Sent a new note';
        void dispatchPartnerPush({
          coupleId: get().coupleId || msg.conversation_id,
          kind: kind === 'image' || kind === 'video' ? 'photo' : 'message',
          title: sender.display_name,
          body: pushPreview,
          route: '/chats',
        });
      }
      return msg;
    },

    votePoll(messageId, optionId) {
      const role = get().currentUserRole ?? 'me';
      const userId = get().profiles[role].id;
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      const messages = get().messages.map((m) => {
        if (m.id !== messageId || !m.poll) return m;
        const options = m.poll.options.map((opt) => {
          const filtered = opt.votes.filter((v) => v !== userId);
          return opt.id === optionId ? { ...opt, votes: [...filtered, userId] } : { ...opt, votes: filtered };
        });
        return { ...m, poll: { ...m.poll, options } };
      });
      set({ messages });
      sync({ messages });
      playMicroSound('tap', get().settings.soundEffects);
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void invokeMessageInteraction(remoteId, 'vote_poll', { option_id: optionId });
      }
    },

    revealWhisper(messageId) {
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      const messages = get().messages.map((m) =>
        m.id === messageId ? { ...m, revealed: true } : m
      );
      set({ messages });
      sync({ messages });
      playMicroSound('reveal', get().settings.soundEffects);
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void invokeMessageInteraction(remoteId, 'reveal_whisper');
      }
    },

    setMyVibe(vibe) {
      const role = get().currentUserRole ?? 'me';
      get().updateProfile(role, { status_text: vibe });
      playMicroSound('tap', get().settings.soundEffects);
    },

    purgeExpiredMessages() {
      const nowMs = Date.now();
      const current = get().messages;
      const filtered = current.filter((m) => !m.expires_at || new Date(m.expires_at).getTime() > nowMs);
      if (filtered.length !== current.length) {
        set({ messages: filtered });
        sync({ messages: filtered });
      }
    },

    sendHeartbeat() {
      playMicroSound('heartbeat', get().settings.soundEffects);
      get().sendMessage({
        kind: 'love_note',
        body: '💓 Sent you a live heartbeat pulse — thinking of you right now',
      });
    },

    editMessage(id, body) {
      const target = get().messages.find((m) => m.id === id);
      const messages = get().messages.map((m) =>
        m.id === id ? { ...m, body, edited_at: new Date().toISOString() } : m
      );
      set({ messages });
      sync({ messages });
      if (target) {
        void editRemoteMessage(UUID_RE.test(target.id) ? target.id : target.client_id, body);
      }
    },

    deleteMessage(id) {
      const target = get().messages.find((m) => m.id === id);
      const messages = get().messages.map((m) =>
        m.id === id ? { ...m, deleted_at: new Date().toISOString(), body: null, media: null } : m
      );
      set({ messages });
      sync({ messages });
      if (target) {
        void deleteRemoteMessage(UUID_RE.test(target.id) ? target.id : target.client_id);
      }
    },

    async retryOutboxMessage(clientId) {
      const target = get().messages.find((m) => m.client_id === clientId || m.id === clientId);
      const pendingBlob = consumePendingMediaBlob(clientId);
      if (target && target.media && (pendingBlob || target.media.isObjectUrl)) {
        const convId = get().conversationId;
        const role = get().currentUserRole ?? 'me';
        const ownerId = get().profiles[role].id;
        let blobToUpload = pendingBlob;
        if (!blobToUpload && target.media.url.startsWith('blob:')) {
          try {
            const resp = await fetch(target.media.url);
            if (resp.ok) blobToUpload = await resp.blob();
          } catch {
            blobToUpload = null;
          }
        }
        if (blobToUpload && UUID_RE.test(convId)) {
          get().patchMessageMedia(clientId, {
            url: target.media.url,
            isObjectUrl: true,
            status: 'sending',
            lastError: undefined,
          });
          const res = await uploadPrivateMedia({
            conversationId: convId,
            ownerId,
            file: blobToUpload,
          });
          if ('error' in res) {
            get().patchMessageMedia(clientId, {
              url: target.media.url,
              isObjectUrl: true,
              status: 'failed',
              lastError: res.error,
            });
            get().pushNotification('photo', 'Media retry failed', res.error, '/chats');
            return;
          }
          clearPendingMediaBlob(clientId);
          get().patchMessageMedia(clientId, {
            url: res.signedUrl,
            storage_path: res.storagePath,
            isObjectUrl: false,
            status: 'sent',
            lastError: undefined,
          });
          await enqueueOutbox({
            client_id: target.client_id,
            conversation_id: convId,
            sender_id: ownerId,
            kind: target.kind,
            body: target.body,
            reply_to_id: target.reply_to_id,
            expires_at: target.expires_at,
            payload: {
              media: {
                id: target.media.id,
                type: target.media.type,
                url: res.signedUrl,
                storage_path: res.storagePath,
                caption: target.media.caption,
                filter: target.media.filter,
                durationSec: target.media.durationSec,
              },
              ...(target.is_snap ? { is_snap: true } : {}),
              ...(target.reply_preview ? { reply_preview: target.reply_preview } : {}),
            },
            status: 'pending',
            attempts: 0,
            created_at: target.created_at,
          });
          await flushOutbox(sendOutboxMessageToSupabase);
          return;
        }
      }
      await retryOutboxItem(clientId, sendOutboxMessageToSupabase);
    },

    toggleReaction(messageId, emoji) {
      const role = get().currentUserRole ?? 'me';
      const userId = get().profiles[role].id;
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      let shouldAdd = true;
      const messages = get().messages.map((m) => {
        if (m.id !== messageId) return m;
        const exists = m.reactions.some((r) => r.emoji === emoji && r.user_id === userId);
        shouldAdd = !exists;
        const reactions = exists
          ? m.reactions.filter((r) => !(r.emoji === emoji && r.user_id === userId))
          : [...m.reactions, { emoji, user_id: userId, created_at: new Date().toISOString() }];
        return { ...m, reactions };
      });
      set({ messages });
      sync({ messages });
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void toggleRemoteReaction(remoteId, userId, emoji, shouldAdd);
      }
    },

    togglePin(messageId) {
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      const messages = get().messages.map((m) =>
        m.id === messageId ? { ...m, pinned_at: m.pinned_at ? null : new Date().toISOString() } : m
      );
      set({ messages });
      sync({ messages });
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void toggleMessagePinRpc(remoteId);
      }
    },

    toggleSaveInChat(messageId) {
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      const messages = get().messages.map((m) =>
        m.id === messageId ? { ...m, saved_in_chat: !m.saved_in_chat } : m
      );
      set({ messages });
      sync({ messages });
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void invokeMessageInteraction(remoteId, 'toggle_save');
      }
    },

    markSnapViewed(messageId) {
      const target = get().messages.find((m) => m.id === messageId || m.client_id === messageId);
      const messages = get().messages.map((m) =>
        m.id === messageId ? { ...m, snap_viewed: true, read_at: m.read_at || new Date().toISOString() } : m
      );
      set({ messages });
      sync({ messages });
      if (target) {
        const remoteId = UUID_RE.test(target.id) ? target.id : target.client_id;
        void invokeMessageInteraction(remoteId, 'mark_snap_viewed');
      }
    },

    markAllRead() {
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const now = new Date().toISOString();
      let changed = false;
      const messages = get().messages.map((m) => {
        if (m.sender_id !== myId && !m.read_at) {
          changed = true;
          return { ...m, read_at: now };
        }
        return m;
      });
      if (changed) {
        set({ messages });
        sync({ messages });
        void markConversationReadRpc(get().conversationId);
      }
    },

    simulatePartnerReply(customText) {
      const role = get().currentUserRole ?? 'me';
      const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
      const partner = get().profiles[partnerRole];
      set({ partnerTyping: true });

      setTimeout(() => {
        const text = customText ?? PARTNER_REPLIES[Math.floor(Math.random() * PARTNER_REPLIES.length)];
        const now = new Date().toISOString();
        const msg: Message = {
          id: `msg-${Date.now()}`,
          conversation_id: CONVERSATION_ID,
          sender_id: partner.id,
          client_id: `cli-${Date.now()}`,
          kind: 'text',
          body: text,
          reply_to_id: null,
          reactions: [],
          edited_at: null,
          deleted_at: null,
          pinned_at: null,
          delivered_at: now,
          read_at: null,
          expires_at: null,
          created_at: now,
        };
        const messages = [...get().messages, msg];
        set({ messages, partnerTyping: false });
        sync({ messages });
        get().pushNotification('message', partner.display_name, text, '/chats');
      }, 1400);
    },

    simulatePartnerSticker() {
      const role = get().currentUserRole ?? 'me';
      const partnerRole: UserRole = role === 'me' ? 'partner' : 'me';
      const partner = get().profiles[partnerRole];
      const stickerIds = ['stk-love-1', 'stk-kiss-1', 'stk-hug-1', 'stk-hrt-1', 'stk-cute-1', 'stk-rom-2'];
      const picked = stickerIds[Math.floor(Math.random() * stickerIds.length)];
      set({ partnerTyping: true });

      setTimeout(() => {
        const now = new Date().toISOString();
        const msg: Message = {
          id: `msg-${Date.now()}`,
          conversation_id: CONVERSATION_ID,
          sender_id: partner.id,
          client_id: `cli-${Date.now()}`,
          kind: 'sticker',
          body: null,
          sticker_id: picked,
          reply_to_id: null,
          reactions: [],
          edited_at: null,
          deleted_at: null,
          pinned_at: null,
          delivered_at: now,
          read_at: null,
          expires_at: null,
          created_at: now,
        };
        const messages = [...get().messages, msg];
        set({ messages, partnerTyping: false });
        sync({ messages });
        get().pushNotification('message', partner.display_name, 'Sent you a sticker 💖', '/chats');
      }, 1100);
    },

    openMediaViewer(messageId) {
      set({ viewerMessageId: messageId });
    },
    closeMediaViewer() {
      set({ viewerMessageId: null });
    },

    startCall(kind) {
      prewarmAudioPlayback();
      const id = `call-${Date.now()}`;
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const roomKey = get().coupleId || get().pairCode || get().conversationId;
      set({
        activeCall: {
          id,
          kind,
          direction: 'outgoing',
          status: 'ringing',
          minimized: false,
          startedAt: null,
          simulated: false,
        },
      });
      if (get().settings.soundEffects) playSoftChime('ring');
      const sendRing = () =>
        broadcastCallSignal(roomKey, {
          type: 'call:ring',
          callId: id,
          kind,
          fromRole: role,
          fromUserId: myId,
        });
      sendRing();
      let ringCount = 0;
      const ringTimer = setInterval(() => {
        const cur = get().activeCall;
        ringCount += 1;
        if (!cur || cur.id !== id || cur.status !== 'ringing') {
          clearInterval(ringTimer);
          return;
        }
        if (ringCount >= 18) {
          clearInterval(ringTimer);
          get().endCall();
          return;
        }
        sendRing();
      }, 2500);
      void dispatchPartnerPush({
        coupleId: get().coupleId || get().conversationId,
        kind: 'incoming_call',
        title: `Incoming ${kind === 'video' ? 'Video' : 'Voice'} Call`,
        body: `${get().profiles[role].display_name} is calling you`,
        route: '/calls',
      });
    },

    simulateIncomingCall(kind) {
      const id = `call-${Date.now()}`;
      set({
        activeCall: {
          id,
          kind,
          direction: 'incoming',
          status: 'ringing',
          minimized: false,
          startedAt: null,
          simulated: false,
        },
      });
      if (get().settings.soundEffects) playSoftChime('ring');
    },

    acceptCall() {
      const cur = get().activeCall;
      if (!cur) return;
      prewarmAudioPlayback();
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const roomKey = get().coupleId || get().pairCode || get().conversationId;
      set({ activeCall: { ...cur, status: 'active', startedAt: Date.now() } });
      const sendAccept = () =>
        broadcastCallSignal(roomKey, {
          type: 'call:accept',
          callId: cur.id,
          fromRole: role,
          fromUserId: myId,
        });
      sendAccept();
      setTimeout(() => {
        if (get().activeCall?.id === cur.id && get().activeCall?.status === 'active') {
          sendAccept();
        }
      }, 600);
    },

    declineCall() {
      const cur = get().activeCall;
      if (!cur) return;
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const partnerId = get().profiles[role === 'me' ? 'partner' : 'me'].id;
      const roomKey = get().coupleId || get().pairCode || get().conversationId;
      const convId = get().conversationId;
      broadcastCallSignal(roomKey, {
        type: 'call:decline',
        callId: cur.id,
        fromRole: role,
        fromUserId: myId,
      });
      const entry: Call = {
        id: cur.id,
        conversation_id: convId,
        caller_id: cur.direction === 'outgoing' ? myId : partnerId,
        callee_id: cur.direction === 'outgoing' ? partnerId : myId,
        kind: cur.kind,
        status: cur.direction === 'incoming' ? 'missed' : 'declined',
        simulated: true,
        answered_at: null,
        ended_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
      const calls = [entry, ...get().calls];
      set({ activeCall: null, calls });
      sync({ calls });
      if (entry.status === 'missed') {
        get().pushNotification('missed_call', 'Missed Call', `Missed ${cur.kind} call`, '/calls');
      }
    },

    endCall() {
      const cur = get().activeCall;
      if (!cur) return;
      const role = get().currentUserRole ?? 'me';
      const myId = get().profiles[role].id;
      const partnerId = get().profiles[role === 'me' ? 'partner' : 'me'].id;
      const roomKey = get().coupleId || get().pairCode || get().conversationId;
      const convId = get().conversationId;
      broadcastCallSignal(roomKey, {
        type: 'call:end',
        callId: cur.id,
        fromRole: role,
        fromUserId: myId,
      });
      const duration = cur.startedAt ? Math.max(1, Math.round((Date.now() - cur.startedAt) / 1000)) : 0;
      const entry: Call = {
        id: cur.id,
        conversation_id: convId,
        caller_id: cur.direction === 'outgoing' ? myId : partnerId,
        callee_id: cur.direction === 'outgoing' ? partnerId : myId,
        kind: cur.kind,
        status: cur.status === 'active' ? 'ended' : 'missed',
        duration_sec: duration,
        simulated: true,
        answered_at: cur.startedAt ? new Date(cur.startedAt).toISOString() : null,
        ended_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
      const calls = [entry, ...get().calls];
      set({ activeCall: null, calls });
      sync({ calls });
    },

    toggleMinimizeCall(minimized) {
      const cur = get().activeCall;
      if (!cur) return;
      set({ activeCall: { ...cur, minimized: minimized ?? !cur.minimized } });
    },

    pushNotification(kind, title, body, action_route) {
      const prefs = get().notifPrefs;
      const notif: AppNotification = {
        id: `notif-${Date.now()}`,
        kind,
        title,
        body: prefs.showPreview ? body : 'New private activity',
        read: false,
        created_at: new Date().toISOString(),
        action_route,
      };
      const notifications = [notif, ...get().notifications].slice(0, 40);
      const toast: InAppToast = { id: notif.id, title: notif.title, body: notif.body, kind };
      set({ notifications, toasts: [...get().toasts, toast] });
      sync({ notifications });

      const nowHm = new Date().toTimeString().slice(0, 5);
      const inQuiet =
        prefs.quietHoursEnabled &&
        (prefs.quietStart <= prefs.quietEnd
          ? nowHm >= prefs.quietStart && nowHm <= prefs.quietEnd
          : nowHm >= prefs.quietStart || nowHm <= prefs.quietEnd);

      if (!inQuiet && prefs.sound && get().settings.soundEffects) playSoftChime('receive');
      if (!inQuiet && prefs.browserPush) triggerBrowserNotification(title, notif.body);

      setTimeout(() => {
        get().dismissToast(toast.id);
      }, 4200);
    },

    markNotifRead(id) {
      const notifications = get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
      set({ notifications });
      sync({ notifications });
    },

    markAllNotifsRead() {
      const notifications = get().notifications.map((n) => ({ ...n, read: true }));
      set({ notifications });
      sync({ notifications });
    },

    clearAllNotifications() {
      set({ notifications: [], toasts: [] });
      sync({ notifications: [] });
    },

    updateNotifPrefs(patch) {
      const notifPrefs = { ...get().notifPrefs, ...patch };
      set({ notifPrefs });
      sync({ notifPrefs });
    },

    dismissToast(id) {
      set({ toasts: get().toasts.filter((t) => t.id !== id) });
    },

    toggleFavoriteSticker(id) {
      const cur = get().favoriteStickers;
      const favoriteStickers = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      set({ favoriteStickers });
      sync({ favoriteStickers });
    },

    recordRecentSticker(id) {
      const recentStickers = [id, ...get().recentStickers.filter((x) => x !== id)].slice(0, 8);
      set({ recentStickers });
      sync({ recentStickers });
    },

    updateWorld(patch) {
      const world = { ...get().world, ...patch };
      set({ world });
      sync({ world });
      if (patch.anniversaryDate) {
        void syncCoupleStartedOnToServer(get().coupleId, patch.anniversaryDate);
      }
    },

    addMemory(item) {
      const role = get().currentUserRole ?? 'me';
      const authorId = get().profiles[role].id;
      const convId = get().conversationId;
      const mem: MemoryItem = {
        ...item,
        id: generateMessageUuid(),
        created_by: authorId,
      };
      const world = { ...get().world, memories: [mem, ...get().world.memories] };
      set({ world });
      sync({ world });

      void (async () => {
        let finalMem = mem;
        if (mem.storage_path && (!mem.image_url || mem.image_url.startsWith('blob:'))) {
          const fresh = await getSignedMediaUrl(mem.storage_path, true);
          if (fresh) {
            finalMem = { ...mem, image_url: fresh };
            const cur = get().world;
            const updatedWorld = {
              ...cur,
              memories: cur.memories.map((m) => (m.id === mem.id ? { ...m, image_url: fresh } : m)),
            };
            set({ world: updatedWorld });
            sync({ world: updatedWorld });
          }
        }
        const res = await createSharedMemoryRemote(convId, authorId, finalMem);
        if (!res.ok && UUID_RE.test(convId)) {
          get().pushNotification('photo', 'Cloud save delayed', res.error || 'Could not sync photo to shared gallery.', '/gallery');
        }
      })();
    },

    toggleFavoriteMemory(id) {
      let nextFav = false;
      const memories = get().world.memories.map((m) => {
        if (m.id !== id) return m;
        nextFav = !m.favorite;
        return { ...m, favorite: nextFav };
      });
      const world = { ...get().world, memories };
      set({ world });
      sync({ world });
      void toggleFavoriteMemoryRemote(id, nextFav);
    },

    addLoveLetter(title, body, mood) {
      const role = get().currentUserRole ?? 'me';
      const letter: LoveLetter = {
        id: `let-${Date.now()}`,
        sender_id: get().profiles[role].id,
        title,
        body,
        mood,
        created_at: new Date().toISOString(),
      };
      const world = { ...get().world, loveLetters: [letter, ...get().world.loveLetters] };
      set({ world });
      sync({ world });
      get().sendMessage({ kind: 'love_note', body: `${title} — ${body}` });
      get().pushNotification('love_note', 'Love Letter Sent 💌', title, '/memories');
    },

    celebrateStreak() {
      const world = {
        ...get().world,
        streakDays: get().world.streakDays + 1,
        lastStreakCelebrated: new Date().toISOString(),
      };
      set({ world, celebrationTrigger: get().celebrationTrigger + 1 });
      sync({ world });
    },

    updateSettings(patch) {
      const settings = { ...get().settings, ...patch };
      applyThemeToDocument(settings.themeMode, settings.chatTheme, settings.frameStyle);
      set({ settings });
      sync({ settings });
    },

    resetDemoData() {
      localStorage.removeItem(STORAGE_KEY);
      applyThemeToDocument(DEFAULT_SETTINGS.themeMode, DEFAULT_SETTINGS.chatTheme, DEFAULT_SETTINGS.frameStyle);
      set({
        currentUserRole: 'me',
        onboarded: true,
        coupleId: null,
        pairCode: '',
        conversationId: CONVERSATION_ID,
        connectionStatus: 'unpaired',
        inviteExpiresAt: null,
        pendingRequest: null,
        profiles: DEMO_PROFILES,
        messages: DEMO_MESSAGES,
        calls: DEMO_CALLS,
        notifications: DEMO_NOTIFICATIONS,
        notifPrefs: DEFAULT_PREFS,
        favoriteStickers: ['stk-love-1', 'stk-kiss-1', 'stk-hrt-1'],
        recentStickers: ['stk-kiss-1', 'stk-love-1'],
        world: DEMO_COUPLE_WORLD,
        settings: DEFAULT_SETTINGS,
        activeCall: null,
      });
    },
  };
});
