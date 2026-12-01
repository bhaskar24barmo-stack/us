import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface Ambient3DOrbProps {
  center?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  pulse?: boolean;
}

/**
 * Calm architectural halo medallion used for presence and touch rituals.
 */
export default function Ambient3DOrb({ center, size = 'md', pulse = false }: Ambient3DOrbProps) {
  const dims =
    size === 'lg'
      ? { box: 'h-40 w-40', core: 'h-24 w-24 text-4xl', ring: 'inset-2' }
      : size === 'sm'
      ? { box: 'h-20 w-20', core: 'h-12 w-12 text-xl', ring: 'inset-1' }
      : { box: 'h-32 w-32', core: 'h-20 w-20 text-3xl', ring: 'inset-1.5' };

  return (
    <div className={`relative ${dims.box} flex items-center justify-center select-none`}>
      <motion.div
        animate={pulse ? { scale: [1, 1.12, 1], opacity: [0.35, 0.65, 0.35] } : { opacity: 0.4 }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-3 rounded-full blur-xl pointer-events-none"
        style={{ background: 'var(--accent-soft)' }}
      />

      <span
        className={`absolute ${dims.ring} rounded-full border border-[var(--border-strong)] pointer-events-none`}
      />

      <motion.div
        animate={pulse ? { scale: [1, 1.03, 1] } : undefined}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className={`relative ${dims.core} rounded-full surface-card border border-[var(--border-strong)] flex items-center justify-center shadow-lg`}
      >
        {center}
      </motion.div>
    </div>
  );
}
