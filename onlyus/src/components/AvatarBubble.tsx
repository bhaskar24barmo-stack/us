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

  const auraRing = profile.aura_ring ?? 'heartbeat';

  // Sculpted Pro multi-layer outer border ring outside the avatar image
  const outerFrameStyle =
    auraRing === 'heartbeat'
      ? {
          ring: 'p-[2.5px] bg-gradient-to-tr from-rose-500 via-pink-400 to-violet-500 shadow-[0_0_18px_-4px_rgba(225,29,72,0.55)]',
        }
      : auraRing === 'golden'
      ? {
          ring: 'p-[2.5px] bg-gradient-to-tr from-amber-300 via-yellow-500 to-orange-400 shadow-[0_0_18px_-4px_rgba(245,158,11,0.5)]',
        }
      : auraRing === 'celestial'
      ? {
          ring: 'p-[2.5px] bg-gradient-to-tr from-sky-400 via-indigo-400 to-fuchsia-500 shadow-[0_0_18px_-4px_rgba(56,189,248,0.5)]',
        }
      : auraRing === 'flame'
      ? {
          ring: 'p-[2.5px] bg-gradient-to-tr from-orange-500 via-amber-400 to-rose-500 shadow-[0_0_18px_-4px_rgba(249,115,22,0.5)]',
        }
      : auraRing === 'rose'
      ? {
          ring: 'p-[2.5px] bg-[var(--accent-primary)] shadow-[0_0_14px_-4px_var(--accent-primary)]',
        }
      : {
          ring: 'p-[1.5px] bg-[var(--border-strong)]',
        };

  const isLateNight = (() => {
    const hour = new Date().getHours();
    return hour >= 23 || hour < 6;
  })();

  return (
    <div className="relative shrink-0 select-none">
      <motion.div
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        className={`rounded-full ${outerFrameStyle.ring} transition-all duration-200`}
      >
        <div className="rounded-full p-[2px] bg-[var(--surface-canvas)]">
          <div
            className={`${dims} rounded-full overflow-hidden flex items-center justify-center`}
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
          </div>
        </div>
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
