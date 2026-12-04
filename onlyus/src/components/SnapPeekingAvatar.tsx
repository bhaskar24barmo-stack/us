import { AnimatePresence, motion } from 'framer-motion';
import RealEmoji from '@/components/RealEmoji';

interface SnapPeekingAvatarProps {
  name: string;
  emoji: string;
  avatarPath?: string | null;
  online: boolean;
  typing: boolean;
  onTap?: () => void;
}

/**
 * Snapchat-style mini peeking avatar that pops up smoothly when your partner
 * is online or typing in the chat.
 */
export default function SnapPeekingAvatar({
  name,
  emoji,
  avatarPath,
  typing,
  onTap,
}: SnapPeekingAvatarProps) {
  if (!typing) return null;

  return (
    <AnimatePresence>
      <motion.button
        type="button"
        onClick={onTap}
        initial={{ y: 24, opacity: 0, scale: 0.8 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 20, opacity: 0, scale: 0.8 }}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: 'spring', stiffness: 350, damping: 25 }}
        className="inline-flex items-center gap-2 self-start rounded-full bg-[var(--surface-elevated)] px-2.5 py-1 border border-[var(--border-strong)] shadow-[var(--card-shadow)] backdrop-blur-md"
      >
        <motion.div
          animate={typing ? { y: [0, -2, 0] } : undefined}
          transition={{ duration: 0.9, repeat: Infinity, ease: [0.16, 1, 0.3, 1] }}
          className="relative h-7 w-7 rounded-full overflow-hidden bg-[var(--accent-primary)] flex items-center justify-center text-xs ring-1 ring-[var(--border-strong)] shrink-0"
        >
          {avatarPath ? (
            <img src={avatarPath} alt={name} className="h-full w-full object-cover" />
          ) : (
            <RealEmoji emoji={emoji || '💖'} size={16} />
          )}
          <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 border border-[var(--surface-elevated)]" />
        </motion.div>

        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
          <span>{typing ? `${name} is typing` : `${name} is in chat`}</span>
          {typing ? (
            <span className="flex gap-0.5 items-center" aria-hidden="true">
              {[0, 0.14, 0.28].map((delay) => (
                <motion.span
                  key={delay}
                  animate={{ opacity: [0.35, 1, 0.35], y: [0, -2, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay, ease: [0.16, 1, 0.3, 1] }}
                  className="h-1 w-1 rounded-full bg-[var(--accent-primary)]"
                />
              ))}
            </span>
          ) : (
            <span className="text-[var(--accent-primary)] text-[10px]">Tap to send love</span>
          )}
        </div>
      </motion.button>
    </AnimatePresence>
  );
}
