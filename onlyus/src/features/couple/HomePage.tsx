import {
  Battery,
  BatteryCharging,
  Bell,
  Camera,
  CheckSquare,
  Flame,
  Heart,
  Image,
  Lock,
  MessageCircleHeart,
  NotebookPen,
  Phone,
  Radio,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AvatarBubble from '@/components/AvatarBubble';
import AvatarStudioModal from '@/components/AvatarStudioModal';
import HeartbeatTouchModal from '@/components/HeartbeatTouchModal';
import LoveStormOverlay from '@/components/LoveStormOverlay';
import LoveWidget from '@/components/LoveWidget';
import RealEmoji from '@/components/RealEmoji';
import WhatsNewSheet from '@/components/WhatsNewSheet';
import TiltCard from '@/components/TiltCard';
import { Button } from '@/design-system/Button';
import { Card } from '@/design-system/Card';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { COPY } from '@/copy';
import { Preferences } from '@capacitor/preferences';
import { t } from '@/lib/i18n';
import { daysTogetherCount, getNextMilestone } from '@/lib/dates';
import { promptOfTheDay } from '@/lib/prompts';
import { getSignedMediaUrl } from '@/services/mediaStorage';
import { supabase } from '@/lib/supabase';
import { UUID_RE } from '@/services/connectionEngine';
import { fetchPartnerBatteryStatus, publishMyBatteryStatus } from '@/services/deviceCare';
import { playSoftChime, triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';
import { Check, Zap } from 'lucide-react';

const MOOD_CHOICES = [
  { emoji: '🥰', label: 'Loved' },
  { emoji: '😌', label: 'Calm' },
  { emoji: '🥺', label: 'Miss you' },
  { emoji: '✨', label: 'Excited' },
  { emoji: '😴', label: 'Sleepy' },
  { emoji: '🤍', label: 'Grateful' },
];

export default function HomePage({ onOpenNotifications }: { onOpenNotifications?: () => void }) {
  const navigate = useNavigate();
  const {
    currentUserRole,
    coupleId,
    conversationId,
    pairCode,
    profiles,
    world,
    messages,
    sendHeartbeat,
    setMyVibe,
    updateWorld,
    celebrateStreak,
  } = useAppStore();

  const nextCountdown = useMemo(() => {
    try {
      const list = JSON.parse(localStorage.getItem('onlyus.countdowns.v1') || '[]') as Array<{
        title: string;
        target_at: string;
      }>;
      const upcoming = [...list].sort(
        (a, b) => new Date(a.target_at).getTime() - new Date(b.target_at).getTime()
      );
      return upcoming[0] ?? null;
    } catch {
      return null;
    }
  }, []);

  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const partner = profiles[role === 'me' ? 'partner' : 'me'];

  useEffect(() => {
    void Preferences.set({ key: 'onlyus_started_on', value: world.anniversaryDate || '' }).catch(() => {});
    void Preferences.set({ key: 'onlyus_partner_name', value: partner.display_name || 'Partner' }).catch(() => {});
    void Preferences.set({ key: 'onlyus_partner_mood', value: partner.status_text || 'Connected' }).catch(() => {});
  }, [world.anniversaryDate, partner.display_name, partner.status_text]);
  const [pingSent, setPingSent] = useState(false);
  const [touchModalOpen, setTouchModalOpen] = useState(false);
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);
  const [partnerCare, setPartnerCare] = useState<{ battery: number | null; charging: boolean; online: boolean }>({
    battery: null,
    charging: false,
    online: false,
  });
  const [answerDraft, setAnswerDraft] = useState(world.myAnswer || '');
  const [nowMs] = useState(() => Date.now());

  // Publish own device battery & fetch partner real battery status from user_presence
  useEffect(() => {
    let mounted = true;

    async function syncPresenceAndBattery() {
      await publishMyBatteryStatus(me.id);
      const care = await fetchPartnerBatteryStatus(partner.id);
      if (mounted) setPartnerCare(care);
    }

    void syncPresenceAndBattery();
    const interval = setInterval(() => void syncPresenceAndBattery(), 30000);

    const presenceChan =
      supabase && UUID_RE.test(partner.id)
        ? supabase
            .channel(`realtime-presence-home-${partner.id}`)
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'user_presence', filter: `user_id=eq.${partner.id}` },
              (payload) => {
                if (payload.new && mounted) {
                  const row = payload.new as { battery_level: number | null; is_charging: boolean; is_online: boolean };
                  setPartnerCare({
                    battery: row.battery_level ?? null,
                    charging: Boolean(row.is_charging),
                    online: Boolean(row.is_online),
                  });
                }
              }
            )
            .subscribe()
        : null;

    return () => {
      mounted = false;
      clearInterval(interval);
      if (supabase && presenceChan) void supabase.removeChannel(presenceChan);
    };
  }, [me.id, partner.id]);

  // Sync Daily Answers with Supabase
  useEffect(() => {
    let mounted = true;
    const todayStr = new Date().toISOString().slice(0, 10);
    const hasCouple = Boolean(coupleId && UUID_RE.test(coupleId));
    const hasConv = Boolean(conversationId && UUID_RE.test(conversationId));

    async function fetchDailyAnswers() {
      if (!supabase || (!hasCouple && !hasConv)) return;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session?.user?.id) return;
        const query = hasCouple
          ? supabase.from('daily_answers').select('*').eq('couple_id', coupleId!).eq('day', todayStr)
          : supabase.from('daily_answers').select('*').eq('conversation_id', conversationId).eq('answer_date', todayStr);
        const { data } = await query;

        if (data && mounted) {
          const rows = data as Array<{ user_id: string; answer: string; revealed?: boolean }>;
          const myRow = rows.find((a) => a.user_id === me.id);
          const partnerRow = rows.find((a) => a.user_id === partner.id);
          if (myRow) updateWorld({ myAnswer: myRow.answer });
          if (partnerRow && (partnerRow.revealed || myRow)) {
            updateWorld({ partnerAnswer: partnerRow.answer });
          }
        }
      } catch (err) {
        console.warn('Failed to fetch daily answers:', err);
      }
    }

    void fetchDailyAnswers();

    const answersChan =
      supabase && (hasCouple || hasConv)
        ? supabase
            .channel(`realtime-answers-home-${coupleId || conversationId}`)
            .on(
              'postgres_changes',
              {
                event: '*',
                schema: 'public',
                table: 'daily_answers',
                filter: hasCouple ? `couple_id=eq.${coupleId}` : `conversation_id=eq.${conversationId}`,
              },
              () => {
                void fetchDailyAnswers();
              }
            )
            .subscribe()
        : null;

    return () => {
      mounted = false;
      if (supabase && answersChan) void supabase.removeChannel(answersChan);
    };
  }, [coupleId, conversationId, me.id, partner.id, updateWorld]);

  const daysTogether = useMemo(
    () => daysTogetherCount(world.anniversaryDate || new Date(nowMs).toISOString().slice(0, 10), new Date(nowMs)),
    [world.anniversaryDate, nowMs]
  );

  const unreadCount = useMemo(
    () => messages.filter((m) => m.sender_id !== me.id && !m.read_at && !m.deleted_at).length,
    [messages, me.id]
  );

  const latestPhotoItem = useMemo(() => {
    const latestChatMsg = [...messages]
      .reverse()
      .find((m) => !m.deleted_at && m.media && m.kind === 'image');
    if (latestChatMsg?.media?.url) {
      return {
        key: latestChatMsg.id,
        url: latestChatMsg.media.url,
        storagePath: latestChatMsg.media.storage_path ?? null,
      };
    }
    const latestMem = world.memories[0];
    if (latestMem?.image_url) {
      return {
        key: latestMem.id,
        url: latestMem.image_url,
        storagePath: latestMem.storage_path ?? null,
      };
    }
    return null;
  }, [messages, world.memories]);

  const [refreshedLatestPhoto, setRefreshedLatestPhoto] = useState<{ key: string; url: string } | null>(null);
  const attemptedPhotoRefreshRef = useRef<Set<string>>(new Set());
  const latestPhoto =
    (latestPhotoItem && refreshedLatestPhoto?.key === latestPhotoItem.key ? refreshedLatestPhoto.url : null) ??
    latestPhotoItem?.url ??
    null;

  const [missingBurstKey, setMissingBurstKey] = useState(0);

  function handleThinkingOfYou() {
    sendHeartbeat();
    playSoftChime('whisper');
    triggerHeartbeatHaptic();
    setPingSent(true);
    setTimeout(() => setPingSent(false), 2200);
  }

  function handleMissingYou() {
    setMissingBurstKey((k) => k + 1);
    playSoftChime('send');
    triggerHeartbeatHaptic();
    useAppStore.getState().sendMessage({
      kind: 'love_note',
      body: 'Thinking of you right now — I miss you so much',
    });
    setPingSent(true);
    setTimeout(() => setPingSent(false), 2400);
  }

  async function handleSaveDailyAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!answerDraft.trim()) return;
    const txt = answerDraft.trim();
    updateWorld({ myAnswer: txt });
    playSoftChime('receive');
    triggerHeartbeatHaptic();

    const todayStr = new Date().toISOString().slice(0, 10);
    if (supabase && UUID_RE.test(me.id) && (coupleId || UUID_RE.test(conversationId))) {
      try {
        await supabase.from('daily_answers').insert({
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `da-${Date.now()}`,
          couple_id: coupleId && UUID_RE.test(coupleId) ? coupleId : null,
          conversation_id: UUID_RE.test(conversationId) ? conversationId : null,
          user_id: me.id,
          answer: txt,
          day: todayStr,
          answer_date: todayStr,
        });
      } catch (err) {
        console.warn('Failed to sync daily answer:', err);
      }
    }
  }

  const { targetDays: nextMilestone, daysLeft: milestoneLeft } = useMemo(
    () => getNextMilestone(daysTogether),
    [daysTogether]
  );

  const reflectionQuestion = useMemo(() => {
    if (world.dailyQuestion && world.dailyQuestion.trim().length > 0) {
      return world.dailyQuestion;
    }
    return promptOfTheDay(pairCode || 'onlyus', new Date(nowMs).toISOString().slice(0, 10));
  }, [world.dailyQuestion, pairCode, nowMs]);

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={
          <>
            <span className="md:hidden font-serif-love text-2xl tracking-tight">{t('app.name')}</span>
            <span className="hidden md:inline font-serif-love text-2xl tracking-tight">{COPY.home.title}</span>
          </>
        }
        right={
          <>
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <Bell className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAvatarStudioOpen(true)}
              aria-label="Customize avatar"
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full"
            >
              <AvatarBubble profile={me} size="sm" showOnline />
            </button>
          </>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Hero 1: CounterHero (Centered digits per Section 10 rule 1) */}
            <TiltCard className="surface-card rounded-[16px] p-5 min-h-[168px] flex flex-col items-center justify-center text-center space-y-2">
              <div className="text-sm font-serif-love italic text-[var(--text-secondary)] flex items-center gap-1.5">
                <Heart className="h-4 w-4 text-[var(--accent-primary)] fill-[var(--accent-primary)]" />
                <span>{COPY.home.daysTogether}</span>
              </div>
              <div className="text-[44px] leading-none font-serif-love tracking-tight tabular-nums text-[var(--text-primary)]">
                {daysTogether}
              </div>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                Next milestone: {nextMilestone} days &middot; {milestoneLeft} days left
              </p>
            </TiltCard>

            {/* Mood Strip (Scroll on narrow phones, full wrap on laptop) */}
            <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible no-scrollbar py-0.5">
              {MOOD_CHOICES.map((m) => {
                const val = `${m.emoji} ${m.label}`;
                const active = me.status_text === val;
                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => {
                      setMyVibe(val);
                      triggerHeartbeatHaptic();
                    }}
                    className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-full text-xs border transition-all flex items-center gap-2 ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                        : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <RealEmoji emoji={m.emoji} size={18} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Partner & Heartbeat 2-column row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Partner Card */}
              <Card variant="surface" className="min-h-[164px] flex flex-col justify-between text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarBubble profile={partner} size="sm" showOnline />
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {partner.display_name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={celebrateStreak}
                    aria-label="Celebrate streak"
                    className="min-h-[44px] min-w-[44px] -my-2 px-1.5 flex items-center justify-end gap-1 text-xs font-semibold text-[var(--semantic-warning)] tabular-nums shrink-0"
                  >
                    <Flame className="h-4 w-4 fill-current" />
                    <span>{world.streakDays}d</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-[var(--text-secondary)] truncate">
                    {(partner.status_text || (partnerCare.online || partner.online ? 'Connected' : 'Away')).replace(/^Online\s*[•·-]\s*/i, '')}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] tabular-nums flex items-center gap-1.5">
                    <span>{partnerCare.online || partner.online ? 'Active now' : 'Away'}</span>
                    {partnerCare.battery !== null && (
                      <>
                        <span>&middot;</span>
                        <span className="inline-flex items-center gap-1">
                          {partnerCare.charging ? (
                            <BatteryCharging className="h-3.5 w-3.5 text-[var(--semantic-success)]" />
                          ) : (
                            <Battery className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                          )}
                          {partnerCare.battery}%
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/chats')}
                  className="min-h-[44px] w-full rounded-[12px] surface-sunken px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] flex items-center justify-between transition-colors"
                >
                  <span>Message</span>
                  {unreadCount > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-primary)] text-white text-[10px] font-bold tabular-nums">
                      {unreadCount}
                    </span>
                  ) : (
                    <MessageCircleHeart className="h-4 w-4 text-[var(--accent-primary)]" />
                  )}
                </button>
              </Card>

              {/* Heartbeat Card */}
              <Card variant="surface" className="min-h-[164px] flex flex-col justify-between text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">Heartbeat</span>
                  <Radio className="h-4 w-4 text-[var(--accent-primary)]" />
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {pingSent ? 'Pulse sent cleanly' : 'Tap to pulse or hold together'}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleThinkingOfYou}
                    className="flex-1 text-xs"
                  >
                    {pingSent ? <Check className="h-4 w-4" /> : <Heart className="h-4 w-4 fill-white" />}
                    <span>{pingSent ? 'Sent' : 'Pulse'}</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setTouchModalOpen(true)}
                    aria-label="Open simultaneous touch"
                    className="min-h-[44px] min-w-[44px] rounded-[12px] surface-sunken text-[var(--accent-primary)] flex items-center justify-center hover:border-[var(--border-strong)] transition-colors"
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            </div>

            {/* Partner Battery Care Alert */}
            {partnerCare.battery !== null && partnerCare.battery <= 20 && !partnerCare.charging && (
              <Card variant="elevated" className="border-amber-500/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Battery className="h-5 w-5 text-[var(--semantic-warning)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--semantic-warning)] truncate">
                      {partner.display_name}&apos;s battery is {partnerCare.battery}%
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      Remind them to plug in soon
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    triggerHeartbeatHaptic();
                    playSoftChime('send');
                    useAppStore.getState().sendMessage({
                      kind: 'text',
                      body: `Quick reminder: your battery is at ${partnerCare.battery}%. Plug in when you can.`,
                    });
                    setPingSent(true);
                    setTimeout(() => setPingSent(false), 2000);
                  }}
                  className="shrink-0"
                >
                  Remind <Zap className="h-3.5 w-3.5 text-[var(--semantic-warning)]" />
                </Button>
              </Card>
            )}

            {/* Daily Reflection Card */}
            <Card variant="surface" className="space-y-3 text-left">
              <div className="text-xs font-semibold text-[var(--accent-primary)] flex items-center gap-2">
                <Sparkles className="h-4 w-4" /> {COPY.home.dailyQuestionTitle}
              </div>
              <p className="font-serif-love text-xl leading-snug text-[var(--text-primary)]">{reflectionQuestion}</p>

              {world.myAnswer ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-[12px] surface-sunken p-3">
                    <div className="text-[11px] text-[var(--accent-primary)] font-semibold mb-1">Your Answer</div>
                    <p className="text-[var(--text-primary)]">{world.myAnswer}</p>
                  </div>
                  <div className="rounded-[12px] surface-sunken p-3">
                    <div className="text-[11px] text-[var(--text-muted)] font-semibold mb-1 flex items-center gap-1">
                      {partner.display_name} {!world.partnerAnswer && <Lock className="h-3 w-3" />}
                    </div>
                    {world.partnerAnswer ? (
                      <p className="text-[var(--text-primary)]">{world.partnerAnswer}</p>
                    ) : (
                      <p className="text-[var(--text-muted)]">Hidden until {partner.display_name} replies today.</p>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveDailyAnswer} className="flex gap-2">
                  <input
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    placeholder={COPY.home.dailyAnswerPlaceholder}
                    className="flex-1 min-h-[44px] rounded-[12px] surface-sunken px-3.5 text-sm outline-none focus:border-[var(--accent-primary)] text-[var(--text-primary)]"
                  />
                  <Button type="submit" variant="primary" size="md" className="shrink-0">
                    {COPY.actions.reveal}
                  </Button>
                </form>
              )}
            </Card>
          </div>

          {/* Secondary Column */}
          <div className="lg:col-span-5 space-y-6">
            <LoveWidget />

            {nextCountdown && (
              <button
                type="button"
                onClick={() => navigate('/countdowns')}
                className="w-full surface-card rounded-[16px] p-4 min-h-[56px] flex items-center justify-between gap-3 text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-[12px] bg-[var(--surface-sunken)] flex items-center justify-center shrink-0">
                    <Timer className="h-5 w-5 text-[var(--semantic-warning)]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-muted)]">Next Countdown</div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">{nextCountdown.title}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--semantic-warning)] shrink-0">
                  {Math.max(0, Math.ceil((new Date(nextCountdown.target_at).getTime() - nowMs) / 86400000))}d left
                </span>
              </button>
            )}

            {latestPhoto && (
              <div
                onClick={() => navigate('/gallery')}
                className="surface-card rounded-[16px] overflow-hidden cursor-pointer hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="h-44 w-full relative">
                  <img
                    src={latestPhoto}
                    alt="Recent memory"
                    onError={() => {
                      if (
                        latestPhotoItem?.storagePath &&
                        !attemptedPhotoRefreshRef.current.has(latestPhotoItem.key)
                      ) {
                        attemptedPhotoRefreshRef.current.add(latestPhotoItem.key);
                        void getSignedMediaUrl(latestPhotoItem.storagePath, true).then((fresh) => {
                          if (fresh) setRefreshedLatestPhoto({ key: latestPhotoItem.key, url: fresh });
                        });
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-4">
                    <div className="text-left">
                      <div className="text-xs font-medium text-white/80">
                        Recent Memory
                      </div>
                      <div className="text-sm font-semibold text-white">Open Memories &rarr;</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Space Row */}
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => navigate('/camera')}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <Camera className="h-5 w-5 text-[var(--accent-primary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Camera</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/calls')}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <Phone className="h-5 w-5 text-[var(--semantic-success)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Calls</span>
              </button>
              <button
                type="button"
                onClick={handleMissingYou}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <Image className="h-5 w-5 text-[var(--accent-secondary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Miss You</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/countdowns')}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <Timer className="h-5 w-5 text-[var(--semantic-warning)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Dates</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/bucket-list')}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <CheckSquare className="h-5 w-5 text-[var(--semantic-success)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Bucket</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/journal')}
                className="min-h-[84px] surface-card rounded-[16px] p-4 flex flex-col items-start justify-between text-left hover:border-[var(--border-strong)] transition-colors"
              >
                <NotebookPen className="h-5 w-5 text-[var(--accent-primary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Journal</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Heartbeat Touch Modal */}
      <HeartbeatTouchModal open={touchModalOpen} onClose={() => setTouchModalOpen(false)} />

      {/* Snap-style Custom Avatar Studio */}
      <AvatarStudioModal open={avatarStudioOpen} onClose={() => setAvatarStudioOpen(false)} />

      {/* Floating Love Storm Burst */}
      <LoveStormOverlay burstKey={missingBurstKey} />

      {/* Welcome to v2 What's New Sheet */}
      <WhatsNewSheet />
    </div>
  );
}
