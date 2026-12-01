import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarHeart, CheckSquare, BookHeart, Sparkles, Heart, Clock, Calendar, StickyNote, Share2, Copy, Check, Mail, Gem } from 'lucide-react';
import ConnectionRhythm from '@/components/ConnectionRhythm';
import { Card } from '@/design-system/Card';
import { useAppStore } from '@/stores/useAppStore';
import { COPY } from '@/copy';

export default function UsHubPage() {
  const navigate = useNavigate();
  const { world, profiles, currentUserRole, pairCode, setPairCode } = useAppStore();
  const [copied, setCopied] = useState(false);
  const [pairingModalOpen, setPairingModalOpen] = useState(false);
  const [codeToJoin, setCodeToJoin] = useState('');
  const role = currentUserRole ?? 'me';
  const partnerRole = role === 'me' ? 'partner' : 'me';
  const partner = profiles[partnerRole];

  async function handleShareCode() {
    const text = `Connect with me on ONLYUS! 💕 Enter my Pair Code: ${pairCode}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'ONLYUS Couple Space',
          text,
          url: window.location.origin,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(pairCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const countdowns = (() => {
    try {
      return (JSON.parse(localStorage.getItem('onlyus.countdowns.v1') || '[]') as Array<{
        title: string;
        target_at: string;
        emoji?: string;
      }>);
    } catch {
      return [];
    }
  })();

  const bucketList = (() => {
    try {
      return (JSON.parse(localStorage.getItem('onlyus.bucket.v1') || '[]') as Array<{
        title: string;
        done_at?: string | null;
      }>);
    } catch {
      return [];
    }
  })();

  const pendingBucket = bucketList.filter((b) => !b.done_at).length;
  const nextCountdown = [...countdowns].sort(
    (a, b) => new Date(a.target_at).getTime() - new Date(b.target_at).getTime()
  )[0];

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10 no-scrollbar">
      <div className="max-w-5xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-serif-love text-white">{COPY.us.title}</h1>
          <p className="text-xs text-white/60">{COPY.us.subtitle}</p>
        </div>
        <div className="h-10 w-10 rounded-full bg-love-gradient flex items-center justify-center shadow-glow-pink text-white">
          <Heart className="h-5 w-5 fill-current" />
        </div>
      </div>

      {/* Hero Relationship Badge */}
      <Card variant="glow" className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)] flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Our Journey
          </span>
          <span className="text-xs px-2.5 py-0.5 rounded-full surface-sunken text-[var(--text-secondary)] tabular-nums">
            {world.streakDays || 1} Days In Love
          </span>
        </div>
        <div className="font-serif-love text-2xl text-[var(--text-primary)] leading-snug">
          Shared life with {partner.display_name}
        </div>
        <p className="text-xs text-[var(--text-muted)] italic">
          &ldquo;{world.dailyRomanticMessage || 'Every moment with you is my favorite memory.'}&rdquo;
        </p>
      </Card>

      <ConnectionRhythm />

      {/* Couple Pairing Card */}
      <Card className="space-y-3 border-rose-glow/30 bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-indigo-500/10">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <Heart className="h-3.5 w-3.5 text-rose-glow fill-rose-glow" /> Private Couple Code
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium">
            Active Space
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-base font-bold text-white tracking-wider">
            {pairCode}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  await navigator.clipboard.writeText(pairCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center gap-1 text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleShareCode}
              className="px-3 py-1.5 rounded-xl bg-love-gradient text-white flex items-center gap-1.5 text-xs font-medium shadow-glow-pink"
            >
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={() => setPairingModalOpen(!pairingModalOpen)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white/80 text-xs font-medium"
            >
              {pairingModalOpen ? 'Close' : 'Link Partner'}
            </button>
          </div>
        </div>

        {pairingModalOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (codeToJoin.trim()) {
                setPairCode(codeToJoin.trim());
                setPairingModalOpen(false);
                setCodeToJoin('');
              }
            }}
            className="pt-2 border-t border-white/10 space-y-2"
          >
            <div className="text-[11px] text-white/60">Enter partner's pair code to link:</div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="ONLYUS-XXXXXX"
                value={codeToJoin}
                onChange={(e) => setCodeToJoin(e.target.value.toUpperCase())}
                className="flex-1 px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs font-mono uppercase text-white focus:outline-none focus:border-rose-glow"
              />
              <button
                type="submit"
                disabled={!codeToJoin.trim()}
                className="px-3 py-1.5 rounded-xl bg-love-gradient text-white text-xs font-semibold shadow-glow-pink disabled:opacity-40"
              >
                Connect
              </button>
            </div>
          </form>
        )}
      </Card>

      {/* Hub Navigation Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Countdowns Card */}
        <Card
          interactive
          onClick={() => navigate('/countdowns')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">{countdowns.length}</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Countdowns</div>
            <div className="text-[11px] text-white/60 truncate">
              {nextCountdown ? nextCountdown.title : 'Plan next event'}
            </div>
          </div>
        </Card>

        {/* Bucket List Card */}
        <Card
          interactive
          onClick={() => navigate('/bucket-list')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center">
              <CheckSquare className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">{pendingBucket} open</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Bucket List</div>
            <div className="text-[11px] text-white/60">Our dream checklist</div>
          </div>
        </Card>

        {/* Love Letters & Journal */}
        <Card
          interactive
          onClick={() => navigate('/journal')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-rose-500/20 text-rose-300 flex items-center justify-center">
              <BookHeart className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">Private</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Love Letters</div>
            <div className="text-[11px] text-white/60">Shared couple diary</div>
          </div>
        </Card>

        {/* Photo Gallery & Memories */}
        <Card
          interactive
          onClick={() => navigate('/gallery')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-violet-500/20 text-violet-300 flex items-center justify-center">
              <CalendarHeart className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">Albums</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Memories</div>
            <div className="text-[11px] text-white/60">Photos & moments</div>
          </div>
        </Card>

        {/* Date Planner */}
        <Card
          interactive
          onClick={() => navigate('/dates')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-pink-500/20 text-rose-300 flex items-center justify-center">
              <Calendar className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">Curate</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Date Planner</div>
            <div className="text-[11px] text-white/60">Romantic outings</div>
          </div>
        </Card>

        {/* Shared Notes */}
        <Card
          interactive
          onClick={() => navigate('/notes')}
          className="cursor-pointer space-y-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <div className="h-9 w-9 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
              <StickyNote className="h-5 w-5" />
            </div>
            <span className="text-[11px] font-semibold text-white/50">Lists</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">Shared Notes</div>
            <div className="text-[11px] text-white/60">Lists & secret ideas</div>
          </div>
        </Card>
      </div>

      {/* Romantic Milestones Preview */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-soft">
            Relationship Milestones
          </div>
        </div>
        <div className="space-y-2.5 text-xs text-white/80">
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/5">
            <div className="h-8 w-8 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center shrink-0">
              <Mail className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-white">First Message Sent</div>
              <div className="text-[11px] text-white/50">Where your private space began</div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/5">
            <div className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
              <Gem className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-white">Anniversary Date</div>
              <div className="text-[11px] text-white/50">
                {world.anniversaryDate || 'Celebrated every year'}
              </div>
            </div>
          </div>
        </div>
      </Card>
      </div>
    </div>
  );
}
