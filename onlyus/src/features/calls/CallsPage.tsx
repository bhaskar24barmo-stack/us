import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AvatarBubble from '@/components/AvatarBubble';
import { ListStateBanner } from '@/components/ListStateGuard';
import { Badge } from '@/design-system/Badge';
import { Button } from '@/design-system/Button';
import { Card } from '@/design-system/Card';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { COPY } from '@/copy';
import { getLiveKitConfig } from '@/services/livekit';
import { useAppStore } from '@/stores/useAppStore';

function formatDur(sec?: number) {
  if (!sec) return 'No answer';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export default function CallsPage() {
  const navigate = useNavigate();
  const { currentUserRole, profiles, calls, pairCode, startCall } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const partner = profiles[role === 'me' ? 'partner' : 'me'];

  const lk = getLiveKitConfig();

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.calls.title}</span>}
        subtitle={lk.configured ? 'LiveKit HD Connected' : 'Private Voice & Video'}
        onBack={() => navigate('/chats')}
        hideBackOnDesktop
        right={
          <div className="flex md:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => startCall('voice')}
              aria-label="Start voice call"
              className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--accent-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Phone className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => startCall('video')}
              aria-label="Start video call"
              className="min-h-[44px] min-w-[44px] rounded-[12px] bg-[var(--accent-primary)] text-white flex items-center justify-center shadow-sm hover:brightness-110 transition-all"
            >
              <Video className="h-5 w-5" />
            </button>
          </div>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <ListStateBanner showUnpaired paired={Boolean(pairCode)} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Quick Call Card */}
          <div className="lg:col-span-5">
            <Card variant="elevated" className="p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <AvatarBubble profile={partner} size="lg" showOnline />
                <div className="flex-1 min-w-0 text-left">
                  <h2 className="font-serif-love text-xl text-[var(--text-primary)] truncate">
                    {partner.display_name}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {partner.status_text || 'Ready to talk'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => startCall('voice')}
                  className="text-xs"
                >
                  <Phone className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>{COPY.calls.voiceCall}</span>
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => startCall('video')}
                  className="text-xs"
                >
                  <Video className="h-4 w-4" />
                  <span>{COPY.calls.videoCall}</span>
                </Button>
              </div>
            </Card>
          </div>

          {/* Recent Call History */}
          <div className="lg:col-span-7 space-y-2.5 text-left">
          <h3 className="text-xs font-semibold text-[var(--text-muted)] px-1">Recent Calls</h3>
          {calls.length === 0 ? (
            <EmptyState
              icon={<Phone className="h-5 w-5" />}
              title={COPY.calls.emptyTitle}
              description={COPY.calls.emptyDesc}
              actionLabel={COPY.calls.emptyAction}
              onAction={() => startCall('voice')}
            />
          ) : (
            <div className="surface-card rounded-[16px] overflow-hidden divide-y divide-[var(--border-subtle)]">
              {calls.map((c) => {
                const isOutgoing = c.caller_id === me.id;
                const isMissed = c.status === 'missed' || c.status === 'declined';
                return (
                  <div
                    key={c.id}
                    className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-10 w-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                          isMissed
                            ? 'bg-[var(--accent-soft)] text-[var(--text-danger)]'
                            : 'surface-sunken text-[var(--text-secondary)]'
                        }`}
                      >
                        {isMissed ? (
                          <PhoneMissed className="h-4 w-4" />
                        ) : isOutgoing ? (
                          <PhoneOutgoing className="h-4 w-4 text-[var(--semantic-success)]" />
                        ) : (
                          <PhoneIncoming className="h-4 w-4 text-[var(--accent-primary)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                          <span className="truncate">{partner.display_name}</span>
                          <Badge tone="neutral">{c.kind}</Badge>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                          {isMissed ? 'Missed' : formatDur(c.duration_sec)} &middot;{' '}
                          {new Date(c.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startCall(c.kind)}
                      aria-label={`Call back ${c.kind}`}
                      className="min-h-[44px] min-w-[44px] rounded-[12px] surface-sunken flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors shrink-0"
                    >
                      {c.kind === 'video' ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
