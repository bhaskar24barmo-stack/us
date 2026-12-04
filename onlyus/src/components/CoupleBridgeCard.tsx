import { motion } from 'framer-motion';
import { Check, Clock, Heart, ShieldCheck, Sparkles, X } from 'lucide-react';
import AvatarBubble from '@/components/AvatarBubble';
import { Button } from '@/design-system/Button';
import type { ConnectionStatus, PartnerConnectionRequest, Profile } from '@/types/models';

interface CoupleBridgeCardProps {
  me: Profile;
  partner: Profile;
  connectionStatus: ConnectionStatus;
  pairCode: string;
  pendingRequest?: PartnerConnectionRequest | null;
  onApproveRequest?: () => void;
  onDeclineRequest?: () => void;
  onManageConnection?: () => void;
}

export default function CoupleBridgeCard({
  me,
  partner,
  connectionStatus,
  pairCode,
  pendingRequest,
  onApproveRequest,
  onDeclineRequest,
  onManageConnection,
}: CoupleBridgeCardProps) {
  const isConnected = connectionStatus === 'connected';
  const isPendingApproval = connectionStatus === 'approval_pending' && Boolean(pendingRequest);
  const isRequestSent = connectionStatus === 'request_sent';

  const statusMeta = isConnected
    ? {
        label: 'Characters Linked',
        pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
        lineClass: 'from-[var(--accent-primary)] via-emerald-400 to-[var(--accent-secondary)]',
      }
    : isPendingApproval
    ? {
        label: 'Approval Requested',
        pillClass: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
        lineClass: 'from-amber-400 via-[var(--accent-primary)] to-amber-400',
      }
    : isRequestSent
    ? {
        label: 'Awaiting Approval',
        pillClass: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
        lineClass: 'from-sky-400 via-[var(--accent-secondary)] to-sky-400',
      }
    : {
        label: pairCode ? 'Invite Active' : 'Not Connected',
        pillClass: 'bg-[var(--surface-sunken)] text-[var(--text-muted)] border-[var(--border-subtle)]',
        lineClass: 'from-[var(--border-subtle)] via-[var(--border-strong)] to-[var(--border-subtle)]',
      };

  const partnerPreview: Profile = isPendingApproval && pendingRequest
    ? {
        ...partner,
        display_name: pendingRequest.fromName,
        avatar_path: pendingRequest.fromAvatar ?? partner.avatar_path,
        avatar_emoji: pendingRequest.fromEmoji || partner.avatar_emoji,
        online: true,
      }
    : partner;

  return (
    <div className="pro-frame-card rounded-[24px] p-4 sm:p-5 space-y-4 overflow-hidden">
      {/* Top Status Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] truncate">
            Couple Link Status
          </span>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.pillClass}`}>
          {statusMeta.label}
        </span>
      </div>

      {/* Dual Character Visual Connection Stage */}
      <div className="relative rounded-[18px] surface-sunken border border-[var(--border-subtle)] px-3 py-4 flex items-center justify-between gap-2">
        {/* Me */}
        <motion.div
          animate={isConnected ? { x: [0, 3, 0] } : undefined}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="flex flex-col items-center gap-1.5 min-w-[78px]"
        >
          <AvatarBubble profile={me} size="md" showOnline />
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[84px]">
            {me.display_name}
          </span>
        </motion.div>

        {/* Animated Connection Tether */}
        <div className="flex-1 flex flex-col items-center justify-center gap-1.5 px-1">
          <div className="relative w-full h-1 rounded-full bg-[var(--border-subtle)] overflow-hidden">
            <motion.div
              animate={
                isConnected || isPendingApproval || isRequestSent
                  ? { x: ['-40%', '40%', '-40%'] }
                  : undefined
              }
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              className={`h-full w-3/4 mx-auto rounded-full bg-gradient-to-r ${statusMeta.lineClass} ${
                isConnected || isPendingApproval || isRequestSent ? 'opacity-100' : 'opacity-35'
              }`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <motion.div
              animate={isConnected ? { scale: [1, 1.15, 1] } : undefined}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className={`h-8 w-8 rounded-full flex items-center justify-center border ${
                isConnected
                  ? 'bg-love-gradient border-white/25 text-white shadow-glow-pink'
                  : isPendingApproval
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'surface-card border-[var(--border-strong)] text-[var(--text-muted)]'
              }`}
            >
              {isConnected ? (
                <Heart className="h-4 w-4 fill-white" />
              ) : isPendingApproval || isRequestSent ? (
                <Clock className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </motion.div>
          </div>
          {pairCode && (
            <span className="text-[10px] font-mono tracking-wider text-[var(--text-muted)]">
              {pairCode}
            </span>
          )}
        </div>

        {/* Partner */}
        <motion.div
          animate={isConnected ? { x: [0, -3, 0] } : undefined}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className={`flex flex-col items-center gap-1.5 min-w-[78px] ${
            !isConnected && !isPendingApproval ? 'opacity-65' : ''
          }`}
        >
          <AvatarBubble profile={partnerPreview} size="md" showOnline={isConnected || isPendingApproval} />
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[84px]">
            {isConnected || isPendingApproval ? partnerPreview.display_name : 'Partner'}
          </span>
        </motion.div>
      </div>

      {/* Mutual Approval Request Card */}
      {isPendingApproval && pendingRequest && (
        <div className="rounded-[18px] bg-[var(--accent-soft)] border border-[var(--accent-primary)]/40 p-3.5 space-y-3">
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {pendingRequest.fromName} wants to connect with you
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
              Approve this request to link your characters, chat, and private memories together.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onDeclineRequest}
              className="flex-1 gap-1.5"
            >
              <X className="h-3.5 w-3.5" />
              Decline
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onApproveRequest}
              className="flex-1 gap-1.5"
            >
              <Check className="h-3.5 w-3.5" />
              Approve &amp; Connect
            </Button>
          </div>
        </div>
      )}

      {onManageConnection && (
        <Button
          type="button"
          variant={isConnected ? 'secondary' : 'primary'}
          size="sm"
          onClick={onManageConnection}
          className="w-full"
        >
          {isConnected ? 'Manage QR & Connection' : 'Connect Partner with QR or Code'}
        </Button>
      )}
    </div>
  );
}
