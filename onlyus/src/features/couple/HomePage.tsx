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
            <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-full bg-ink-900 border border-white/25 flex items-center justify-center text-white/80 group-hover:text-white group-hover:border-rose-400 transition-colors shadow">
              <Pencil className="h-2.5 w-2.5" />
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white">
              {t('app.name')}
            </h1>
            <p className="text-xs text-white/60 truncate">
              {me.display_name} &amp; {partner.display_name}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/calls')}
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-2xl glass flex items-center justify-center text-white/80 hover:text-white transition-colors"
            title="Romantic Calls"
            aria-label="Calls"
          >
            <Phone className="h-5 w-5 text-emerald-400" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/camera')}
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-2xl glass flex items-center justify-center text-white/80 hover:text-white transition-colors"
            title="Couple Snaps"
            aria-label="Camera"
          >
            <Camera className="h-5 w-5 text-rose-glow" />
          </button>
          <button
            type="button"
            onClick={celebrateStreak}
            className="min-h-[44px] px-3.5 py-2 rounded-2xl glass border border-amber-400/30 flex items-center gap-1.5 text-xs font-semibold text-amber-200"
          >
            <Flame className="h-4 w-4 text-amber-400 fill-amber-400" />
            <span>{world.streakDays}d</span>
          </button>
        </div>
      </div>

      {/* Days Together Hero Card */}
      <TiltCard className="glass-premium rounded-[28px] p-5 sm:p-6 bg-love-gradient-soft border border-white/15 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-rose-soft font-semibold flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-rose-glow fill-rose-glow" /> Days Together
            </div>
            <div className="text-4xl font-extrabold tracking-tight tabular-nums mt-1.5 text-white">
              {daysTogether} <span className="text-lg font-medium text-white/60">days</span>
            </div>
            <p className="text-xs text-white/55 mt-1 font-medium">
              Since {new Date(world.anniversaryDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={handleMissingYou}
              className="px-3.5 py-2.5 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors min-h-[44px]"
            >
              <Sparkles className="h-3.5 w-3.5 text-rose-soft" />
              <span>Miss You</span>
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={handleThinkingOfYou}
              className="px-4 py-2.5 rounded-2xl bg-love-gradient text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow-pink min-h-[44px]"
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
        <div className="rounded-2xl bg-black/25 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-white/50">
              {partner.display_name}&apos;s Status
            </div>
            <div className="text-xs font-medium truncate mt-0.5 text-white/90">
              {partner.status_text || 'Connected'}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {partnerCare.battery !== null ? (
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/10 text-white/85 flex items-center gap-1 font-medium border border-white/10 tabular-nums">
                {partnerCare.charging ? (
                  <BatteryCharging className="h-3 w-3 text-emerald-300" />
                ) : (
                  <Battery className="h-3 w-3 text-rose-soft" />
                )}
                {partnerCare.charging ? `${partnerCare.battery}% Charging` : `${partnerCare.battery}%`}
              </span>
            ) : null}
            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/10 text-white/80 font-medium">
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
          className="rounded-3xl bg-amber-500/15 border border-amber-400/40 p-3.5 flex items-center justify-between gap-3 shadow-glow-amber"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-full bg-amber-400/20 flex items-center justify-center shrink-0">
              <Battery className="h-5 w-5 text-amber-400 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-amber-200 truncate">
                {partner.display_name}&apos;s battery is low ({partnerCare.battery}%)
              </div>
              <p className="text-[10px] text-white/70 truncate">
                Remind their phone to charge to stay connected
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
            className="shrink-0 px-3 py-1.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-ink-950 text-xs font-bold shadow-md shadow-amber-400/20 active:scale-95 transition-transform flex items-center gap-1"
          >
            Remind <Zap className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {/* Heartbeat Touch Banner */}
      <button
        type="button"
        onClick={() => setTouchModalOpen(true)}
        className="w-full glass rounded-3xl p-4 border border-rose-glow/30 flex items-center justify-between gap-3 text-left hover:border-rose-glow/60 transition-all bg-gradient-to-r from-rose-500/10 via-transparent to-violet-500/10 shadow-glass"
      >
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-love-gradient flex items-center justify-center text-xl shadow-glow-pink shrink-0">
            <Radio className="h-5 w-5 text-white animate-pulse" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              Simultaneous Heartbeat Touch
            </div>
            <p className="text-[11px] text-white/60">
              Hold the screen together to feel each other&apos;s pulse in real-time
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-xl bg-white/10 text-[10px] font-semibold text-rose-soft">
          Touch →
        </span>
      </button>

      {/* Quick Navigation Actions */}
      <div className="grid grid-cols-4 gap-3">
        <motion.button
          whileHover={{ y: -3, scale: 1.02 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={() => navigate('/chats')}
          className="relative glass rounded-2xl py-3.5 flex flex-col items-center gap-1.5 hover:border-rose-glow/50 transition-all shadow-lg border border-white/10"
        >
          <MessageCircleHeart className="h-6 w-6 text-rose-400 drop-shadow-[0_2px_8px_rgba(251,113,133,0.5)]" />
          <span className="text-[11px] font-semibold text-white/90">Chat</span>
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-2 h-4 min-w-[16px] px-1 rounded-full bg-rose-glow text-[10px] font-bold flex items-center justify-center shadow-glow-pink">
              {unreadCount}
            </span>
          )}
        </motion.button>
        <motion.button
          whileHover={{ y: -3, scale: 1.02 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={() => navigate('/camera')}
          className="glass rounded-2xl py-3.5 flex flex-col items-center gap-1.5 hover:border-violet-400/50 transition-all shadow-lg border border-white/10"
        >
          <Camera className="h-6 w-6 text-violet-400 drop-shadow-[0_2px_8px_rgba(167,139,250,0.5)]" />
          <span className="text-[11px] font-semibold text-white/90">Camera</span>
        </motion.button>
        <motion.button
          whileHover={{ y: -3, scale: 1.02 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={() => navigate('/gallery')}
          className="glass rounded-2xl py-3.5 flex flex-col items-center gap-1.5 hover:border-sky-400/50 transition-all shadow-lg border border-white/10"
        >
          <Image className="h-6 w-6 text-sky-400 drop-shadow-[0_2px_8px_rgba(56,189,248,0.5)]" />
          <span className="text-[11px] font-semibold text-white/90">Memories</span>
        </motion.button>
        <motion.button
          whileHover={{ y: -3, scale: 1.02 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={() => navigate('/calls')}
          className="glass rounded-2xl py-3.5 flex flex-col items-center gap-1.5 hover:border-emerald-400/50 transition-all shadow-lg border border-white/10"
        >
          <Phone className="h-6 w-6 text-emerald-400 drop-shadow-[0_2px_8px_rgba(52,211,153,0.5)]" />
          <span className="text-[11px] font-semibold text-white/90">Call</span>
        </motion.button>
      </div>

      {/* My Mood Check-in */}
      <div className="glass rounded-3xl p-4 space-y-3 border border-white/10">
        <div className="text-xs font-semibold uppercase tracking-wider text-white/70">Current Mood</div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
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
                className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs border transition-all flex items-center gap-2 ${
                  active
                    ? 'bg-love-gradient text-white border-transparent shadow-glow-pink font-semibold'
                    : 'bg-white/5 border-white/10 text-white/75 hover:text-white'
                }`}
              >
                <RealEmoji emoji={m.emoji} size={15} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Love Spark Card */}
      <LoveWidget />

      {/* Today's Question (Locked until answered) */}
      <div className="glass rounded-3xl p-4 space-y-3 border border-white/10">
        <div className="flex items-center gap-2 text-xs font-semibold text-rose-soft">
          <Sparkles className="h-4 w-4 text-rose-glow" /> Daily Couple Reflection
        </div>
        <p className="text-sm font-medium leading-snug">{world.dailyQuestion}</p>

        {world.myAnswer ? (
          <div className="space-y-2 text-xs">
            <div className="rounded-2xl bg-white/5 p-3 border border-white/10">
              <div className="text-[10px] text-rose-soft font-semibold mb-0.5">Your Answer</div>
              <p className="text-white/90">{world.myAnswer}</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 border border-white/10">
              <div className="text-[10px] text-violet-300 font-semibold mb-0.5 flex items-center gap-1">
                {partner.display_name}&apos;s Answer {!world.partnerAnswer && <Lock className="h-3 w-3" />}
              </div>
              {world.partnerAnswer ? (
                <p className="text-white/90">{world.partnerAnswer}</p>
              ) : (
                <p className="text-white/55 text-xs flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Hidden until {partner.display_name} submits their reflection today.</span>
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
              className="flex-1 rounded-2xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-xs outline-none focus:border-rose-glow text-white"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="px-4 py-2 text-xs font-semibold shrink-0 shadow-glow-pink"
            >
              {COPY.actions.reveal}
            </Button>
          </form>
        )}
      </div>

      {/* Recent Memory & Couple Shortcuts */}
      {latestPhoto && (
        <div
          onClick={() => navigate('/gallery')}
          className="glass rounded-3xl overflow-hidden border border-white/10 cursor-pointer"
        >
          <div className="h-36 w-full relative">
            <img src={latestPhoto} alt="Recent memory" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-3.5">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-rose-soft font-semibold">
                  Recent Memory
                </div>
                <div className="text-xs font-medium text-white">Open Private Gallery →</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <motion.button
          whileHover={{ y: -2, scale: 1.02 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={() => navigate('/countdowns')}
          className="glass rounded-2xl p-3.5 flex flex-col items-start gap-2 text-left border border-white/10 hover:border-amber-400/40 shadow-md transition-all"
        >
          <div className="p-2 rounded-xl bg-amber-400/10">
            <Timer className="h-4 w-4 text-amber-300" />
          </div>
          <span className="text-xs font-semibold text-white/90">Countdowns</span>
        </motion.button>
        <motion.button
          whileHover={{ y: -2, scale: 1.02 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={() => navigate('/bucket-list')}
          className="glass rounded-2xl p-3.5 flex flex-col items-start gap-2 text-left border border-white/10 hover:border-emerald-400/40 shadow-md transition-all"
        >
          <div className="p-2 rounded-xl bg-emerald-400/10">
            <CheckSquare className="h-4 w-4 text-emerald-300" />
          </div>
          <span className="text-xs font-semibold text-white/90">Bucket List</span>
        </motion.button>
        <motion.button
          whileHover={{ y: -2, scale: 1.02 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={() => navigate('/journal')}
          className="glass rounded-2xl p-3.5 flex flex-col items-start gap-2 text-left border border-white/10 hover:border-rose-400/40 shadow-md transition-all"
        >
          <div className="p-2 rounded-xl bg-rose-400/10">
            <NotebookPen className="h-4 w-4 text-rose-300" />
          </div>
          <span className="text-xs font-semibold text-white/90">Journal</span>
        </motion.button>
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
