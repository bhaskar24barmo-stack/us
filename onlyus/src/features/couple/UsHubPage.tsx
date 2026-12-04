import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  BookHeart,
  Clock,
  Calendar,
  StickyNote,
  QrCode,
  Mail,
  Gem,
} from 'lucide-react';
import AvatarBubble from '@/components/AvatarBubble';
import ConnectionRhythm from '@/components/ConnectionRhythm';
import CoupleConnectionHub from '@/components/CoupleConnectionHub';
import SharedMomentsTimeline from '@/components/SharedMomentsTimeline';
import { Card } from '@/design-system/Card';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Sheet } from '@/design-system/Sheet';
import { useAppStore } from '@/stores/useAppStore';
import { COPY } from '@/copy';

export default function UsHubPage() {
  const navigate = useNavigate();
  const { world, profiles, messages, currentUserRole, pairCode, connectionStatus } = useAppStore();
  const [pairingModalOpen, setPairingModalOpen] = useState(false);
  const role = currentUserRole ?? 'me';
  const partnerRole = role === 'me' ? 'partner' : 'me';
  const me = profiles[role];
  const partner = profiles[partnerRole];

  const countdowns = (() => {
    try {
      return JSON.parse(localStorage.getItem('onlyus.countdowns.v1') || '[]') as Array<{
        title: string;
        target_at: string;
      }>;
    } catch {
      return [];
    }
  })();

  const bucketList = (() => {
    try {
      return JSON.parse(localStorage.getItem('onlyus.bucket.v1') || '[]') as Array<{
        title: string;
        done_at?: string | null;
      }>;
    } catch {
      return [];
    }
  })();

  const pendingBucket = bucketList.filter((b) => !b.done_at).length;
  const nextCountdown = [...countdowns].sort(
    (a, b) => new Date(a.target_at).getTime() - new Date(b.target_at).getTime()
  )[0];
  const activeMessageCount = messages.filter((m) => !m.deleted_at).length;
  const memoriesCount = world.memories.length;

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.us.title}</span>}
        right={
          <button
            type="button"
            onClick={() => setPairingModalOpen(true)}
            className="min-h-[44px] px-3.5 rounded-[12px] surface-card text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 border border-[var(--border-strong)]"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>
              {connectionStatus === 'approval_pending'
                ? 'Approve Partner'
                : pairCode || 'Connect QR'}
            </span>
          </button>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <Sheet
          open={pairingModalOpen}
          onClose={() => setPairingModalOpen(false)}
          title="QR & Partner Approval"
        >
          <CoupleConnectionHub onConnected={() => setPairingModalOpen(false)} />
        </Sheet>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Journey + 2x2 Shortcuts + Journal */}
          <div className="lg:col-span-7 space-y-6">
            {/* Hero 1: Our Journey Stats */}
            <Card variant="glow" className="space-y-3 text-left">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center -space-x-2">
                  <AvatarBubble profile={me} size="sm" />
                  <AvatarBubble profile={partner} size="sm" />
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full surface-sunken text-[var(--text-secondary)]">
                  Our Journey
                </span>
              </div>
              <div className="font-serif-love text-2xl text-[var(--text-primary)] leading-snug">
                {me.display_name} &amp; {partner.display_name}
              </div>
              <div className="text-xs text-[var(--text-muted)] tabular-nums">
                {world.streakDays || 1} {(world.streakDays || 1) === 1 ? 'day' : 'days'} &middot; {activeMessageCount} messages &middot; {memoriesCount} memories
              </div>
            </Card>

            {/* 2 x 2 Feature Grid */}
            <div className="grid grid-cols-2 gap-3">
              <Card
                interactive
                onClick={() => navigate('/countdowns')}
                className="cursor-pointer min-h-[104px] flex flex-col justify-between text-left"
              >
                <div className="flex items-center justify-between">
                  <Clock className="h-5 w-5 text-amber-400" />
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                    {countdowns.length}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Countdowns</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    {nextCountdown ? nextCountdown.title : 'Plan next event'}
                  </div>
                </div>
              </Card>

              <Card
                interactive
                onClick={() => navigate('/bucket-list')}
                className="cursor-pointer min-h-[104px] flex flex-col justify-between text-left"
              >
                <div className="flex items-center justify-between">
                  <CheckSquare className="h-5 w-5 text-emerald-400" />
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                    {pendingBucket} open
                  </span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Bucket list</div>
                  <div className="text-xs text-[var(--text-muted)]">Our dream checklist</div>
                </div>
              </Card>

              <Card
                interactive
                onClick={() => navigate('/dates')}
                className="cursor-pointer min-h-[104px] flex flex-col justify-between text-left"
              >
                <div className="flex items-center justify-between">
                  <Calendar className="h-5 w-5 text-[var(--accent-primary)]" />
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">Curate</span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Date planner</div>
                  <div className="text-xs text-[var(--text-muted)]">Planned outings</div>
                </div>
              </Card>

              <Card
                interactive
                onClick={() => navigate('/notes')}
                className="cursor-pointer min-h-[104px] flex flex-col justify-between text-left"
              >
                <div className="flex items-center justify-between">
                  <StickyNote className="h-5 w-5 text-sky-400" />
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">Lists</span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Shared notes</div>
                  <div className="text-xs text-[var(--text-muted)]">Pinned ideas</div>
                </div>
              </Card>
            </div>

            {/* Wide Journal Card */}
            <Card
              interactive
              onClick={() => navigate('/journal')}
              className="cursor-pointer min-h-[84px] flex items-center justify-between gap-4 text-left"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-[12px] bg-[var(--accent-soft)] flex items-center justify-center shrink-0">
                  <BookHeart className="h-5 w-5 text-[var(--accent-primary)]" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Journal</div>
                  <div className="text-xs text-[var(--text-muted)]">Private, shared, and sealed letters</div>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)] shrink-0">Open &rarr;</span>
            </Card>
          </div>

          {/* Right Column: Connection Rhythm + Shared Moments + Milestones */}
          <div className="lg:col-span-5 space-y-6">
            <ConnectionRhythm />

            <SharedMomentsTimeline />

            {/* Milestones Preview */}
            <Card className="space-y-3 text-left">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Relationship Milestones
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center gap-3 p-3 rounded-[12px] surface-sunken">
                  <Mail className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">First Message Sent</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Where your private space began</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-[12px] surface-sunken">
                  <Gem className="h-4 w-4 text-amber-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">Anniversary Date</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {world.anniversaryDate || 'Celebrated every year'}
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
