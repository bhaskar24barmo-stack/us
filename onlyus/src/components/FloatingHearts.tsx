import { useReducedMotion } from 'framer-motion';
import { useAppStore } from '@/stores/useAppStore';

/**
 * Calm editorial atmospheric layer: subtle paper/silk vignette without floating text glyphs.
 */
export default function FloatingHearts({ density = 'normal' }: { density?: 'subtle' | 'normal' }) {
  const sysReduced = useReducedMotion();
  const override = useAppStore((s) => s.settings.reducedMotionOverride);
  const opacity = sysReduced || override ? 0.25 : density === 'subtle' ? 0.45 : 0.7;

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 transition-opacity duration-500"
      style={{ opacity }}
      aria-hidden="true"
    >
      <div
        className="absolute -top-32 -left-24 h-96 w-96 rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 72%)' }}
      />
      <div
        className="absolute -bottom-32 -right-24 h-[28rem] w-[28rem] rounded-full blur-3xl opacity-70"
        style={{ background: 'radial-gradient(circle, rgba(148, 163, 184, 0.08) 0%, transparent 72%)' }}
      />
    </div>
  );
}
