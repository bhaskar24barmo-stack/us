import { motion } from 'framer-motion';
import RealEmoji from '@/components/RealEmoji';
import type { Profile } from '@/types/models';

interface AvatarBubbleProps {
  profile: Profile;
  /** Canonical Design System v2.0 sizes: sm=32dp, md=48dp, lg/xl=96dp */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showOnline?: boolean;
}

export default function AvatarBubble({ profile, size = 'md', showOnline = false }: AvatarBubbleProps) {
  const dims =
    size === 'xl' || size === 'lg'
      ? 'h-24 w-24'
      : size === 'sm'
      ? 'h-8 w-8'
      : 'h-12 w-12';

  const fallbackPx = size === 'xl' || size === 'lg' ? 40 : size === 'sm' ? 16 : 22;

  const auraRing = profile.aura_ring ?? 'none';

  // 3dp Aura ring outside the avatar image, never inside it
  const outerRingClass =
    auraRing === 'heartbeat'
      ? 'ring-[3px] ring-rose-500/80 ring-offset-2 ring-offset-[var(--surface-canvas)]'
      : auraRing === 'golden'
      ? 'ring-[3px] ring-amber-400/85 ring-offset-2 ring-offset-[var(--surface-canvas)]'
      : auraRing === 'flame'
      ? 'ring-[3px] ring-orange-500/85 ring-offset-2 ring-offset-[var(--surface-canvas)]'
      : auraRing === 'rose'
      ? 'ring-[3px] ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--surface-canvas)]'
      : 'ring-1 ring-[var(--border-strong)]';

  const isLateNight = (() => {
    const hour = new Date().getHours();
    return hour >= 23 || hour < 6;
  })();

  return (
    <div className="relative shrink-0 select-none">
      <motion.div
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        className={`${dims} rounded-full overflow-hidden flex items-center justify-center ${outerRingClass} transition-all duration-200`}
        style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
      >
        {profile.avatar_path ? (
          <img
            src={profile.avatar_path}
            alt={profile.display_name}
            className="h-full w-full object-cover object-center rounded-full"
            loading="lazy"
          />
        ) : (
          <RealEmoji emoji={profile.avatar_emoji || '💖'} size={fallbackPx} />
        )}
      </motion.div>

      {/* Online Pulse Indicator */}
      {showOnline && profile.online && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 border-2 border-[var(--surface-canvas)]" />
        </span>
      )}

      {/* Late night sleep indicator */}
      {showOnline && !profile.online && isLateNight && (
        <span className="absolute -top-1.5 -right-1 select-none pointer-events-none">
          <RealEmoji emoji="💤" size={13} />
        </span>
      )}
    </div>
  );
}
