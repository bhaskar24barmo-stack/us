import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import BottomNav from '@/components/BottomNav';
import CommandPalette from '@/components/CommandPalette';
import ConfettiBurst from '@/components/ConfettiBurst';
import DesktopSidebar from '@/components/DesktopSidebar';
import FloatingHearts from '@/components/FloatingHearts';
import InstallAppBar from '@/components/InstallAppBar';
import NativeOAuthReturnOverlay from '@/components/NativeOAuthReturnOverlay';
import NetworkStatusPill from '@/components/NetworkStatusPill';
import PageTransition from '@/components/PageTransition';
import { useAuth } from '@/features/auth/authStore';
import SplashAndOnboarding from '@/features/auth/SplashAndOnboarding';
import LockGate from '@/features/lock/LockGate';
import MediaViewerModal from '@/features/media/MediaViewerModal';
import NotificationCenter, { ToastStack } from '@/features/notifications/NotificationCenter';
import { subscribeCallSignals } from '@/services/callSignaling';
import { hydrateSingleMessageMedia, mapRowToMessage } from '@/services/chatSync';
import { getSignedMediaUrl } from '@/services/mediaStorage';
import { subscribeConnectionRealtime, UUID_RE } from '@/services/connectionEngine';
import { subscribePairHandshake } from '@/services/pairingFlow';
import {
  cancelCallNotification,
  initNotificationActionListeners,
  initNotificationChannel,
  playSoftChime,
  savePushTokenToSupabase,
  triggerCallNotification,
  triggerDeviceNotification,
} from '@/services/notifications';
import { initNativeShell, registerAndroidFcmPush } from '@/features/native/capacitorBridge';
import { CONVERSATION_ID } from '@/data/demoData';
import { parseOnlyUsDeepLink, savePendingJoinCode } from '@/lib/pairing';
import { supabase } from '@/lib/supabase';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { applyThemeToDocument, THEME_META } from '@/design-system/tokens';
import { useAppStore } from '@/stores/useAppStore';

const ActiveCallOverlay = lazy(() => import('@/features/calls/ActiveCallOverlay'));

const HomePage = lazy(() => import('@/features/couple/HomePage'));
const ChatPage = lazy(() => import('@/features/chat/ChatPage'));
const CameraPage = lazy(() => import('@/features/camera/CameraPage'));
const CallsPage = lazy(() => import('@/features/calls/CallsPage'));
const GalleryPage = lazy(() => import('@/features/gallery/GalleryPage'));
const MorePage = lazy(() => import('@/features/settings/MorePage'));
const ProfilePage = lazy(() => import('@/features/settings/ProfilePage'));
const SecuritySettings = lazy(() => import('@/features/settings/SecuritySettings'));
const UsHubPage = lazy(() => import('@/features/couple/UsHubPage'));
const CountdownsPage = lazy(() => import('@/features/couple/CountdownsPage'));
const BucketListPage = lazy(() => import('@/features/couple/BucketListPage'));
const JournalPage = lazy(() => import('@/features/couple/JournalPage'));
const DatePlannerPage = lazy(() => import('@/features/couple/DatePlannerPage'));
const SharedNotesPage = lazy(() => import('@/features/couple/SharedNotesPage'));
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
const DesignLabPage = lazy(() => import('@/features/settings/DesignLabPage'));
const PrivacyPage = lazy(() => import('@/features/settings/PrivacyPage'));

function RouteLoader() {
  return (
    <div className="h-full w-full flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-rose-glow border-t-transparent animate-spin" />
    </div>
  );
}

function AppRoutes({
  onOpenNotifications,
  onOpenCommandPalette,
}: {
  onOpenNotifications: () => void;
  onOpenCommandPalette: () => void;
}) {
  const location = useLocation();
  const hideNav = location.pathname === '/camera' || location.pathname === '/chats';

  return (
    <div className="flex h-full w-full overflow-hidden">
      <DesktopSidebar onOpenCommandPalette={onOpenCommandPalette} />
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        <main className="relative z-10 h-full w-full overflow-hidden">
          <PageTransition>
            <Suspense fallback={<RouteLoader />}>
              <Routes location={location}>
                <Route path="/" element={<Navigate to="/home" replace />} />
                <Route path="/home" element={<HomePage onOpenNotifications={onOpenNotifications} />} />
                <Route path="/chats" element={<ChatPage onOpenNotifications={onOpenNotifications} />} />
                <Route path="/camera" element={<CameraPage />} />
                <Route path="/calls" element={<CallsPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/more" element={<MorePage onOpenNotifications={onOpenNotifications} />} />
                <Route path="/memories" element={<Navigate to="/gallery" replace />} />
                <Route path="/us" element={<UsHubPage />} />
                <Route path="/profile" element={<ProfilePage onOpenNotifications={onOpenNotifications} />} />
                <Route path="/settings/security" element={<SecuritySettings />} />
                <Route path="/countdowns" element={<CountdownsPage />} />
                <Route path="/bucket-list" element={<BucketListPage />} />
                <Route path="/journal" element={<JournalPage />} />
                <Route path="/dates" element={<DatePlannerPage />} />
                <Route path="/notes" element={<SharedNotesPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot" element={<ForgotPasswordPage />} />
                <Route path="/reset" element={<ResetPasswordPage />} />
                <Route path="/design-lab" element={<DesignLabPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="*" element={<Navigate to="/home" replace />} />
              </Routes>
            </Suspense>
          </PageTransition>
        </main>
        {!hideNav && <BottomNav />}
      </div>
    </div>
  );
}

export default function App() {
  const { session } = useAuth();
  const {
    currentUserRole,
    onboarded,
    coupleId,
    pairCode,
    conversationId,
    connectionStatus,
    pendingRequest,
    settings,
    profiles,
    messages,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [bannerApproving, setBannerApproving] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const activeRole = currentUserRole ?? 'me';
  const partnerRole = activeRole === 'me' ? 'partner' : 'me';
  const myId = profiles[activeRole]?.id;
  const partnerId = profiles[partnerRole]?.id;
  const unreadChats = messages.filter((m) => m.sender_id !== myId && !m.read_at && !m.deleted_at).length;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = unreadChats > 0 ? `(${unreadChats}) ONLYUS` : 'ONLYUS';
    }
  }, [unreadChats]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const mode = settings.themeMode ?? 'dark';
    const syncTheme = () => {
      const resolved = applyThemeToDocument(mode, settings.chatTheme, settings.frameStyle);
      const bg = THEME_META[resolved].bgHex;
      if (typeof document !== 'undefined') {
        document.documentElement.style.backgroundColor = bg;
      }
      void StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
      void StatusBar.setStyle({
        style: THEME_META[resolved].isLight ? Style.Light : Style.Dark,
      }).catch(() => {});
    };

    syncTheme();

    if (mode === 'auto' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
      const lightMq = window.matchMedia('(prefers-color-scheme: light)');
      darkMq?.addEventListener?.('change', syncTheme);
      lightMq?.addEventListener?.('change', syncTheme);
      return () => {
        darkMq?.removeEventListener?.('change', syncTheme);
        lightMq?.removeEventListener?.('change', syncTheme);
      };
    }
  }, [settings.themeMode, settings.chatTheme, settings.frameStyle]);

  useEffect(() => {
    useAuth.getState().init();
    void initNotificationChannel();
    void SplashScreen.hide().catch(() => {});

    const applyIncomingJoinLink = async (rawCode: string, route?: string | null) => {
      const hasSession = Boolean(supabase && (await supabase.auth.getSession()).data.session?.user?.id);
      if (!hasSession) {
        savePendingJoinCode(rawCode);
        return;
      }
      const res = await useAppStore.getState().sendConnectionRequest(rawCode);
      if (res.ok && route && window.location.pathname !== route) {
        window.history.pushState({}, '', route);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    };

    // Handle ?join=ONLYUS-XXXXXX QR web links opened directly in browser
    if (typeof window !== 'undefined' && window.location.search) {
      const parsedWeb = parseOnlyUsDeepLink(window.location.href);
      if (parsedWeb.pairCode) {
        void applyIncomingJoinLink(parsedWeb.pairCode, parsedWeb.route);
      }
    }

    // Handle native OAuth callback & onlyus:// pairing/chat deep links
    const handleOAuthDeepLink = async (rawUrl?: string | null) => {
      if (!rawUrl) return;
      if (rawUrl.startsWith('onlyus://') || rawUrl.includes('?join=') || rawUrl.includes('&join=')) {
        const parsedDeep = parseOnlyUsDeepLink(rawUrl);
        if (parsedDeep.pairCode) {
          await applyIncomingJoinLink(parsedDeep.pairCode, parsedDeep.route);
          return;
        }
        if (parsedDeep.route && window.location.pathname !== parsedDeep.route) {
          window.history.pushState({}, '', parsedDeep.route);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        if (rawUrl.startsWith('onlyus://')) return;
      }
      if (!rawUrl.startsWith('com.onlyus.app://') && !rawUrl.includes('/auth-callback')) return;
      await Browser.close().catch(() => {});
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('onlyus.pendingNativeOAuth');
      }
      if (!supabase) return;
      try {
        const parsed = new URL(rawUrl);
        const code = parsed.searchParams.get('code');
        if (code) {
          await supabase.auth.exchangeCodeForSession(code);
          return;
        }
        if (parsed.hash) {
          const params = new URLSearchParams(parsed.hash.substring(1));
          const accessToken = params.get('access_token');
          const refreshToken = params.get('refresh_token');
          if (accessToken && refreshToken) {
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
          }
        }
      } catch (err) {
        console.warn('OAuth deep-link parse error:', err);
      }
    };

    void CapApp.getLaunchUrl().then((res) => handleOAuthDeepLink(res?.url));
    const appUrlSub = CapApp.addListener('appUrlOpen', (data) => {
      void handleOAuthDeepLink(data.url);
    });
    const browserDoneSub = Browser.addListener('browserFinished', () => {
      if (supabase) void supabase.auth.getSession();
    });

    initNotificationActionListeners((route) => {
      const normalizedRoute = route === '/chat' ? '/chats' : route;
      if (window.location.pathname !== normalizedRoute) {
        window.history.pushState({}, '', normalizedRoute);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    });

    return () => {
      void appUrlSub.then((h) => h.remove());
      void browserDoneSub.then((h) => h.remove());
    };
  }, []);

  useEffect(() => {
    if (!currentUserRole || !onboarded) return;
    const myId = useAppStore.getState().profiles[currentUserRole].id;
    let cleanupShell: (() => void) | undefined;
    void initNativeShell().then((fn) => {
      cleanupShell = fn;
    });
    void registerAndroidFcmPush(
      (token) => {
        void savePushTokenToSupabase(myId, token);
      },
      (route) => {
        if (window.location.pathname !== route) {
          window.history.pushState({}, '', route);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      }
    );
    return () => cleanupShell?.();
  }, [currentUserRole, onboarded]);

  useEffect(() => {
    if (!currentUserRole || !onboarded || !supabase) return;
    const activeConvId = conversationId || (pairCode ? `conv-${pairCode.toLowerCase()}` : CONVERSATION_ID);
    if (!UUID_RE.test(activeConvId)) return;

    const ch = supabase
      .channel(`app-messages-${activeConvId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeConvId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row?.id) return;
          const mapped = mapRowToMessage(row);
          if (mapped.media?.storage_path) {
            void hydrateSingleMessageMedia(mapped).then((hydrated) => {
              useAppStore.getState().receiveLiveMessage(hydrated);
            });
          } else {
            useAppStore.getState().receiveLiveMessage(mapped);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'message_reactions',
        },
        (payload) => {
          const row = payload.new as { message_id?: string; user_id?: string; emoji?: string; created_at?: string } | undefined;
          if (!row?.message_id || !row.user_id || !row.emoji) return;
          useAppStore.getState().receiveReactionEvent('INSERT', {
            message_id: row.message_id,
            user_id: row.user_id,
            emoji: row.emoji,
            created_at: row.created_at,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'message_reactions',
        },
        (payload) => {
          const oldRow = payload.old as { message_id?: string; user_id?: string; emoji?: string } | undefined;
          if (!oldRow?.message_id || !oldRow.user_id || !oldRow.emoji) return;
          useAppStore.getState().receiveReactionEvent('DELETE', {
            message_id: oldRow.message_id,
            user_id: oldRow.user_id,
            emoji: oldRow.emoji,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'shared_memories',
          filter: `conversation_id=eq.${activeConvId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | undefined)?.id;
            if (oldId) {
              const cur = useAppStore.getState().world;
              useAppStore.getState().updateWorld({
                memories: cur.memories.filter((m) => m.id !== oldId),
              });
            }
            return;
          }
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row?.id) return;
          const item = {
            id: String(row.id),
            title: String(row.title || 'Shared Memory'),
            date: String(row.memory_date || new Date().toISOString().slice(0, 10)),
            note: String(row.body || ''),
            image_url: String(row.image_url || ''),
            storage_path: (row.image_path as string | null) ?? null,
            favorite: Boolean(row.is_favorite),
            created_by: String(row.author_id || ''),
          };
          const applyMemoryUpdate = (resolvedUrl: string) => {
            const finalItem = { ...item, image_url: resolvedUrl || item.image_url };
            const cur = useAppStore.getState().world;
            const exists = cur.memories.some((m) => m.id === finalItem.id);
            const nextMemories = exists
              ? cur.memories.map((m) =>
                  m.id === finalItem.id ? { ...m, ...finalItem, image_url: finalItem.image_url || m.image_url } : m
                )
              : [finalItem, ...cur.memories].sort((a, b) => b.date.localeCompare(a.date));
            useAppStore.getState().updateWorld({ memories: nextMemories });
          };
          if (item.storage_path) {
            void getSignedMediaUrl(item.storage_path).then((signed) => {
              applyMemoryUpdate(signed || item.image_url);
            });
          } else {
            applyMemoryUpdate(item.image_url);
          }
        }
      )
      .subscribe();

    return () => {
      if (supabase) void supabase.removeChannel(ch);
      else void ch.unsubscribe();
    };
  }, [currentUserRole, onboarded, pairCode, conversationId]);

  useEffect(() => {
    if (!currentUserRole || !onboarded) return;
    const callRoomKey = coupleId || pairCode || conversationId;
    return subscribeCallSignals(
      callRoomKey,
      currentUserRole,
      (signal) => {
        const state = useAppStore.getState();
        const partner = state.profiles[currentUserRole === 'me' ? 'partner' : 'me'];

        if (signal.type === 'call:ring') {
          if (!state.activeCall) {
            useAppStore.setState({
              activeCall: {
                id: signal.callId,
                kind: signal.kind,
                direction: 'incoming',
                status: 'ringing',
                minimized: false,
                startedAt: null,
                simulated: false,
              },
            });
            if (state.settings.soundEffects) playSoftChime('ring');
            void triggerCallNotification(partner.display_name, signal.kind);
          }
        } else if (signal.type === 'call:accept') {
          void cancelCallNotification();
          if (state.activeCall?.id === signal.callId && state.activeCall.status === 'ringing') {
            useAppStore.setState({
              activeCall: { ...state.activeCall, status: 'active', startedAt: Date.now() },
            });
          }
        } else if (signal.type === 'call:fallback-p2p') {
          if (state.activeCall?.id === signal.callId && !state.activeCall.forceP2P) {
            useAppStore.setState({
              activeCall: { ...state.activeCall, forceP2P: true },
            });
          }
        } else if (signal.type === 'call:decline' || signal.type === 'call:end') {
          void cancelCallNotification();
          if (state.activeCall?.id === signal.callId) {
            useAppStore.setState({ activeCall: null });
          }
        }
      },
      myId
    );
  }, [currentUserRole, onboarded, coupleId, pairCode, conversationId, myId]);

  // Authoritative Supabase Realtime sync for pairing requests, partner profile & presence
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    return subscribeConnectionRealtime(
      {
        userId: uid,
        coupleId: coupleId ?? null,
        partnerId: partnerId && UUID_RE.test(partnerId) ? partnerId : null,
      },
      {
        onConnectionChanged: () => {
          void useAppStore.getState().hydrateConnectionFromServer(true);
        },
        onPartnerProfileUpdated: (patch) => {
          const state = useAppStore.getState();
          const active = state.currentUserRole ?? 'me';
          const pRole = active === 'me' ? 'partner' : 'me';
          state.updateProfile(pRole, patch);
        },
        onPartnerPresenceUpdated: (patch) => {
          const state = useAppStore.getState();
          const active = state.currentUserRole ?? 'me';
          const pRole = active === 'me' ? 'partner' : 'me';
          state.updateProfile(pRole, patch);
        },
      }
    );
  }, [session?.user?.id, coupleId, partnerId]);

  // Realtime phone notification bridge for server-dispatched notifications (pair requests, calls, messages, notes)
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid || !supabase) return;
    const notifCh = supabase
      .channel(`user-notifications-${uid}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${uid}`,
        },
        (payload) => {
          const row = payload.new as {
            kind?: string;
            title?: string;
            body?: string;
            action_route?: string;
          } | undefined;
          if (!row) return;
          const kind = row.kind || 'message';
          const title = row.title || 'ONLYUS';
          const body = row.body || 'New private activity';
          const route = row.action_route || '/chats';

          if (kind === 'pair_request' || kind === 'pair_approved') {
            void useAppStore.getState().hydrateConnectionFromServer(true);
            void triggerDeviceNotification(title, body, { route: '/us', channelId: 'onlyus-pairing' });
            return;
          }
          if (kind === 'incoming_call') {
            void triggerCallNotification(title, body.toLowerCase().includes('video') ? 'video' : 'voice');
            return;
          }
          const inActiveChat =
            typeof document !== 'undefined' &&
            document.visibilityState === 'visible' &&
            window.location.pathname === '/chats' &&
            route === '/chats';
          if (!inActiveChat) {
            void triggerDeviceNotification(title, body, { route, channelId: 'onlyus-alerts' });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(notifCh);
    };
  }, [session?.user?.id]);

  // Fast Realtime broadcast handshake accelerator while pairCode is active
  useEffect(() => {
    if (!pairCode || !myId) return;
    const handshake = subscribePairHandshake(pairCode, myId, (event) => {
      const store = useAppStore.getState();
      if (event.type === 'pair:request') {
        if (!session) {
          store.receiveConnectionRequest(event.request);
        } else {
          void store.hydrateConnectionFromServer(true);
        }
      } else if (event.type === 'pair:approved') {
        if (!session) {
          void store.approveConnectionRequest({
            display_name: event.approverName,
            avatar_path: event.approverAvatar ?? null,
            avatar_emoji: event.approverEmoji,
          });
        } else {
          void store.hydrateConnectionFromServer(true);
        }
      } else if (event.type === 'pair:declined') {
        void store.declineConnectionRequest();
      }
    });
    return () => handshake.unsubscribe();
  }, [pairCode, myId, session]);

  const wallpaperBg =
    settings.wallpaper === 'nebula'
      ? 'bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.16),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(225,29,72,0.12),transparent_55%)] bg-[var(--surface-canvas)]'
      : settings.wallpaper === 'minimal'
      ? 'bg-[var(--surface-canvas)]'
      : 'bg-editorial-canvas';

  return (
    <MotionConfig reducedMotion={settings.reducedMotionOverride ? 'always' : 'user'}>
      <NativeOAuthReturnOverlay />
      <BrowserRouter>
        <div className="h-full w-full flex items-center justify-center bg-[var(--bg-outer)]">
          <div
            className={`relative h-full w-full overflow-hidden ${wallpaperBg}`}
          >
            {!currentUserRole || !onboarded ? (
              typeof window !== 'undefined' && window.location.pathname === '/privacy' ? (
                <Suspense fallback={<RouteLoader />}>
                  <PrivacyPage />
                </Suspense>
              ) : typeof window !== 'undefined' && window.location.pathname === '/forgot' ? (
                <Suspense fallback={<RouteLoader />}>
                  <ForgotPasswordPage />
                </Suspense>
              ) : typeof window !== 'undefined' && window.location.pathname === '/reset' ? (
                <Suspense fallback={<RouteLoader />}>
                  <ResetPasswordPage />
                </Suspense>
              ) : (
                <SplashAndOnboarding />
              )
            ) : (
              <LockGate>
                <div className="relative h-full w-full overflow-hidden">
                  {(settings.wallpaper === 'hearts' || settings.wallpaper === 'constellation') && (
                    <FloatingHearts density="subtle" />
                  )}
                  <ToastStack />
                  {connectionStatus === 'approval_pending' && pendingRequest && (
                    <div
                      role="dialog"
                      aria-label="Partner connection request"
                      className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,420px)] surface-elevated border border-[var(--accent-primary)]/45 rounded-[20px] p-4 shadow-[var(--card-shadow)] space-y-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {pendingRequest.fromName} wants to connect with you
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          Approve to link your characters, chat, calls, and memories.
                        </p>
                        {bannerError && (
                          <p className="text-[11px] text-[var(--text-danger)] mt-1">{bannerError}</p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={bannerApproving}
                          onClick={() => {
                            setBannerError(null);
                            void useAppStore.getState().declineConnectionRequest();
                          }}
                          className="flex-1 min-h-[40px] rounded-[12px] surface-sunken border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={bannerApproving}
                          onClick={() => {
                            setBannerApproving(true);
                            setBannerError(null);
                            void useAppStore
                              .getState()
                              .approveConnectionRequest()
                              .then((res) => {
                                if (!res.ok) setBannerError(res.error ?? 'Could not approve request.');
                              })
                              .finally(() => setBannerApproving(false));
                          }}
                          className="flex-1 min-h-[40px] rounded-[12px] bg-[var(--accent-primary)] text-xs font-semibold text-white disabled:opacity-60"
                        >
                          {bannerApproving ? 'Linking…' : 'Approve & Connect'}
                        </button>
                      </div>
                    </div>
                  )}
                  <InstallAppBar />
                  <NetworkStatusPill />
                  <ConfettiBurst />
                  <Suspense fallback={null}>
                    <ActiveCallOverlay />
                  </Suspense>
                  <MediaViewerModal />
                  <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
                  <NotificationCenter open={notifOpen} onClose={() => setNotifOpen(false)} />
                  <AppRoutes
                    onOpenNotifications={() => setNotifOpen(true)}
                    onOpenCommandPalette={() => setCmdOpen(true)}
                  />
                </div>
              </LockGate>
            )}
          </div>
        </div>
      </BrowserRouter>
    </MotionConfig>
  );
}
