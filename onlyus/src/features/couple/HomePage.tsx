import { motion } from 'framer-motion';
import {
  Battery,
  BatteryCharging,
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
import { useEffect, useMemo, useState } from 'react';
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
import { COPY } from '@/copy';
import { CONVERSATION_ID } from '@/data/demoData';
import { t } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { fetchPartnerBatteryStatus, publishMyBatteryStatus } from '@/services/deviceCare';
import { playSoftChime, triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';
import { Check, Pencil, Zap } from 'lucide-react';

const MOOD_CHOICES = [
  { emoji: '🥰', label: 'Loved' },
  { emoji: '😌', label: 'Calm' },
  { emoji: '🥺', label: 'Miss you' },
  { emoji: '✨', label: 'Excited' },
  { emoji: '😴', label: 'Sleepy' },
  { emoji: '🤍', label: 'Grateful' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const {
    currentUserRole,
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

    const presenceChan = supabase
      ? supabase
          .channel(`realtime-presence-home`)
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

    async function fetchDailyAnswers() {
      if (!supabase) return;
      try {
        const { data } = await supabase
          .from('daily_answers')
          .select('*')
          .eq('conversation_id', CONVERSATION_ID)
          .eq('answer_date', todayStr);

        if (data && mounted) {
          const myRow = data.find((a: { user_id: string; answer: string }) => a.user_id === me.id);
          const partnerRow = data.find((a: { user_id: string; answer: string }) => a.user_id === partner.id);
          if (myRow) updateWorld({ myAnswer: myRow.answer });
          if (partnerRow) updateWorld({ partnerAnswer: partnerRow.answer });
        }
      } catch (err) {
        console.warn('Failed to fetch daily answers:', err);
      }
    }

    void fetchDailyAnswers();

    const answersChan = supabase
      ? supabase
          .channel(`realtime-answers-home`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'daily_answers', filter: `conversation_id=eq.${CONVERSATION_ID}` },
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
  }, [me.id, partner.id, updateWorld]);

  const daysTogether = useMemo(() => {
    const start = new Date(world.anniversaryDate || new Date(nowMs).toISOString().slice(0, 10));
    const diff = nowMs - start.getTime();
    return Math.max(1, Math.floor(diff / 86_400_000));
  }, [world.anniversaryDate, nowMs]);

  const unreadCount = useMemo(
    () => messages.filter((m) => m.sender_id !== me.id && !m.read_at && !m.deleted_at).length,
    [messages, me.id]
  );

  const latestPhoto = useMemo(
    () =>
      [...messages]
        .reverse()
        .find((m) => !m.deleted_at && m.media && m.kind === 'image')?.media?.url ??
      world.memories[0]?.image_url ??
      null,
    [messages, world.memories]
  );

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
      body: `🥺 Thinking of you right now — I miss you so much 💕`,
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
    if (supabase) {
      try {
        await supabase.from('daily_answers').insert({
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `da-${Date.now()}`,
          conversation_id: CONVERSATION_ID,
          question_id: '4a28983c-da6f-4ffd-a948-decab3ce394f',
          user_id: me.id,
          answer: txt,
          answer_date: todayStr,
        });
      } catch (err) {
        console.warn('Failed to sync daily answer:', err);
      }
    }
  }

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10 no-scrollbar">
      <div className="max-w-5xl mx-auto space-y-5">
      {/* Couple Header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setAvatarStudioOpen(true)}
          className="flex items-center gap-3 text-left group min-w-0"
          title="Customize Character Avatar"
        >
          <div className="relative flex -space-x-3 shrink-0">
            <AvatarBubble profile={me} size="md" />
            <AvatarBubble profile={partner} size="md" showOnline />
            <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-full surface-card border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors shadow">
              <Pencil className="h-2.5 w-2.5" />
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-serif-love tracking-tight text-[var(--text-primary)] leading-none">
              {me.display_name} <span className="italic text-[var(--accent-primary)]">&amp;</span> {partner.display_name}
            </h1>
            <p className="text-xs text-[var(--text-muted)] truncate mt-1">
              {t('app.name')} &middot; Private Space
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/calls')}
            className="min-h-[42px] min-w-[42px] h-10 w-10 rounded-xl surface-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Voice & Video Calls"
            aria-label="Calls"
          >
            <Phone className="h-4 w-4 text-emerald-400" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/camera')}
            className="min-h-[42px] min-w-[42px] h-10 w-10 rounded-xl surface-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Camera Snap"
            aria-label="Camera"
          >
            <Camera className="h-4 w-4 text-[var(--accent-primary)]" />
          </button>
          <button
            type="button"
            onClick={celebrateStreak}
            className="min-h-[42px] px-3 py-1.5 rounded-xl surface-card flex items-center gap-1.5 text-xs font-semibold text-amber-400 tabular-nums"
          >
            <Flame className="h-4 w-4 fill-amber-400" />
            <span>{world.streakDays}d</span>
          </button>
        </div>
      </div>

      {/* Responsive Desktop Bento Grid (single column on mobile, asymmetric 12-col on lg+) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Primary Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Days Together Hero Card */}
          <TiltCard className="surface-card rounded-[24px] p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)] font-semibold flex items-center gap-1.5">
                  <Heart className="h-3.5 w-3.5 text-[var(--accent-primary)] fill-[var(--accent-primary)]" /> Days Together
                </div>
                <div className="text-5xl font-serif-love tracking-tight tabular-nums mt-1.5 text-[var(--text-primary)] leading-none">
                  {daysTogether} <span className="text-xl italic font-normal text-[var(--text-muted)]">days</span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-2 font-medium">
                  Since {new Date(world.anniversaryDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleMissingYou}
                  className="px-3.5 py-2 rounded-xl surface-sunken hover:border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-semibold flex items-center gap-1.5 transition-colors min-h-[42px]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>Miss You</span>
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleThinkingOfYou}
                  className="px-4 py-2 rounded-xl bg-love-gradient text-white text-xs font-semibold flex items-center gap-1.5 min-h-[42px]"
                >
                  {pingSent ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Sent</span>
                    </>
                  ) : (
                    <>
                      <Heart className="h-4 w-4 fill-white" />
                      <span>Send Pulse</span>
                    </>
                  )}
                </motion.button>
              </div>
            </div>

            {/* Partner Mood & Battery Care Status */}
            <div className="rounded-xl surface-sunken px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {partner.display_name}&apos;s Status
                </div>
                <div className="text-xs font-medium truncate mt-0.5 text-[var(--text-primary)]">
                  {partner.status_text || 'Connected'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {partnerCare.battery !== null ? (
                  <span className="text-[10px] px-2.5 py-0.5 rounded-full surface-card text-[var(--text-secondary)] flex items-center gap-1 font-medium tabular-nums">
                    {partnerCare.charging ? (
                      <BatteryCharging className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Battery className="h-3 w-3 text-[var(--accent-primary)]" />
                    )}
                    {partnerCare.charging ? `${partnerCare.battery}% Charging` : `${partnerCare.battery}%`}
                  </span>
                ) : null}
                <span className="text-[10px] px-2.5 py-0.5 rounded-full surface-card text-[var(--text-secondary)] font-medium flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 rounded-full ${partnerCare.online || partner.online ? 'bg-emerald-400' : 'bg-zinc-400'}`} />
                  {partnerCare.online || partner.online ? 'Online' : 'Away'}
                </span>
              </div>
            </div>
          </TiltCard>

          {/* Partner Battery Care Alert */}
          {partnerCare.battery !== null && partnerCare.battery <= 20 && !partnerCare.charging && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-full bg-amber-400/20 flex items-center justify-center shrink-0">
                  <Battery className="h-5 w-5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-300 truncate">
                    {partner.display_name}&apos;s battery is low ({partnerCare.battery}%)
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">
                    Send a gentle reminder to plug in
                  </p>
                </div>
              </div>
              <button
                type="button"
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
                className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-ink-950 text-xs font-bold transition-colors flex items-center gap-1"
              >
                Remind <Zap className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}

          {/* Daily Couple Reflection (Locked until answered) */}
          <div className="surface-card rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] font-semibold text-[var(--text-muted)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" /> Daily Couple Reflection
            </div>
            <p className="font-serif-love text-xl leading-snug text-[var(--text-primary)]">{world.dailyQuestion}</p>

            {world.myAnswer ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl surface-sunken p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--accent-primary)] font-semibold mb-1">Your Answer</div>
                  <p className="text-[var(--text-primary)]">{world.myAnswer}</p>
                </div>
                <div className="rounded-xl surface-sunken p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] font-semibold mb-1 flex items-center gap-1">
                    {partner.display_name}&apos;s Answer {!world.partnerAnswer && <Lock className="h-3 w-3" />}
                  </div>
                  {world.partnerAnswer ? (
                    <p className="text-[var(--text-primary)]">{world.partnerAnswer}</p>
                  ) : (
                    <p className="text-[var(--text-muted)] text-xs flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>Hidden until {partner.display_name} replies today.</span>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveDailyAnswer} className="flex gap-2">
                <input
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  placeholder={COPY.home.dailyAnswerPlaceholder}
                  className="flex-1 rounded-xl surface-sunken px-3.5 py-2.5 text-xs outline-none focus:border-[var(--accent-primary)] text-[var(--text-primary)]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="px-4 py-2 text-xs font-semibold shrink-0"
                >
                  {COPY.actions.reveal}
                </Button>
              </form>
            )}
          </div>

          {/* Conversation Prompt */}
          <LoveWidget />
        </div>

        {/* Right Secondary Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Quick Navigation Grid */}
          <div className="grid grid-cols-4 lg:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/chats')}
              className="relative surface-card rounded-2xl py-3.5 px-3 flex flex-col lg:flex-row lg:justify-between items-center gap-1.5 hover:border-[var(--border-strong)] transition-all"
            >
              <span className="flex flex-col lg:flex-row items-center gap-1.5 lg:gap-2.5">
                <MessageCircleHeart className="h-5 w-5 text-[var(--accent-primary)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Chat</span>
              </span>
              {unreadCount > 0 && (
                <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-rose-glow text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate('/camera')}
              className="surface-card rounded-2xl py-3.5 px-3 flex flex-col lg:flex-row items-center gap-1.5 lg:gap-2.5 hover:border-[var(--border-strong)] transition-all"
            >
              <Camera className="h-5 w-5 text-violet-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Camera</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/gallery')}
              className="surface-card rounded-2xl py-3.5 px-3 flex flex-col lg:flex-row items-center gap-1.5 lg:gap-2.5 hover:border-[var(--border-strong)] transition-all"
            >
              <Image className="h-5 w-5 text-sky-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Memories</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/calls')}
              className="surface-card rounded-2xl py-3.5 px-3 flex flex-col lg:flex-row items-center gap-1.5 lg:gap-2.5 hover:border-[var(--border-strong)] transition-all"
            >
              <Phone className="h-5 w-5 text-emerald-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Call</span>
            </button>
          </div>

          {/* Current Mood Check-in */}
          <div className="surface-card rounded-[24px] p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Current Mood
            </div>
            <div className="flex flex-wrap gap-2">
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
                    className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs border transition-all flex items-center gap-1.5 ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                        : 'surface-sunken text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <RealEmoji emoji={m.emoji} size={14} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Heartbeat Touch Banner */}
          <button
            type="button"
            onClick={() => setTouchModalOpen(true)}
            className="w-full surface-card rounded-[24px] p-4 flex items-center justify-between gap-3 text-left hover:border-[var(--border-strong)] transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center shrink-0">
                <Radio className="h-5 w-5 text-[var(--accent-primary)]" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Simultaneous Heartbeat Touch
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Hold together to feel each other&apos;s pulse
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg surface-sunken text-[11px] font-semibold text-[var(--accent-primary)]">
              Open
            </span>
          </button>

          {/* Next Countdown Preview */}
          {nextCountdown && (
            <button
              type="button"
              onClick={() => navigate('/countdowns')}
              className="w-full surface-card rounded-[24px] p-4 flex items-center justify-between gap-3 text-left hover:border-[var(--border-strong)] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-amber-400/12 flex items-center justify-center shrink-0">
                  <Timer className="h-5 w-5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Next Milestone</div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{nextCountdown.title}</div>
                </div>
              </div>
              <span className="text-xs font-semibold tabular-nums text-amber-400 shrink-0">
                {Math.max(0, Math.ceil((new Date(nextCountdown.target_at).getTime() - nowMs) / 86400000))}d
              </span>
            </button>
          )}

          {/* Recent Memory Spotlight */}
          {latestPhoto && (
            <div
              onClick={() => navigate('/gallery')}
              className="surface-card rounded-[24px] overflow-hidden cursor-pointer hover:border-[var(--border-strong)] transition-all"
            >
              <div className="h-44 w-full relative">
                <img src={latestPhoto} alt="Recent memory" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-white/75 font-semibold">
                      Recent Memory
                    </div>
                    <div className="text-xs font-semibold text-white">Open Memories Gallery &rarr;</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Couple Shortcuts */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/countdowns')}
              className="surface-card rounded-2xl p-3 flex flex-col items-start gap-2 text-left hover:border-[var(--border-strong)] transition-all"
            >
              <Timer className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Countdowns</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/bucket-list')}
              className="surface-card rounded-2xl p-3 flex flex-col items-start gap-2 text-left hover:border-[var(--border-strong)] transition-all"
            >
              <CheckSquare className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Bucket List</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/journal')}
              className="surface-card rounded-2xl p-3 flex flex-col items-start gap-2 text-left hover:border-[var(--border-strong)] transition-all"
            >
              <NotebookPen className="h-4 w-4 text-[var(--accent-primary)]" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">Journal</span>
            </button>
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
    </div>
  );
}
