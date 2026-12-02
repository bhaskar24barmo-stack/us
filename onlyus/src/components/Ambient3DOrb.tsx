import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useAppStore } from '@/stores/useAppStore';

interface Ambient3DOrbProps {
  center?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  pulse?: boolean;
}

/**
 * Tactile 3D glass sphere medallion with layered specular rim depth for call and touch rituals.
 */
export default function Ambient3DOrb({ center, size = 'md', pulse = false }: Ambient3DOrbProps) {
  const sysReduced = useReducedMotion();
  const override = useAppStore((s) => s.settings.reducedMotionOverride);
  const reduceMotion = Boolean(sysReduced || override);

  const dims =
    size === 'lg'
      ? { box: 'h-44 w-44', core: 'h-24 w-24 text-4xl', ring1: 'inset-2', ring2: 'inset-0' }
      : size === 'sm'
      ? { box: 'h-20 w-20', core: 'h-12 w-12 text-xl', ring1: 'inset-1', ring2: 'inset-0' }
      : { box: 'h-32 w-32', core: 'h-20 w-20 text-3xl', ring1: 'inset-1.5', ring2: 'inset-0' };

  return (
    <div
      className={`relative ${dims.box} flex items-center justify-center select-none`}
      style={{ perspective: '900px', transformStyle: 'preserve-3d' }}
    >
      <motion.div
        animate={
          pulse && !reduceMotion
            ? { scale: [1, 1.15, 1], opacity: [0.32, 0.65, 0.32] }
            : { opacity: 0.38 }
        }
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-3 rounded-full blur-2xl pointer-events-none"
        style={{ background: 'var(--accent-soft)' }}
      />

      {/* Tilted 3D Depth Halo */}
      <motion.span
        animate={!reduceMotion ? { rotateZ: 360 } : undefined}
        transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
        className={`absolute ${dims.ring1} rounded-full border border-[var(--border-strong)] pointer-events-none`}
        style={{ transform: 'rotateX(64deg) rotateY(14deg)' }}
      />

      <motion.span
        animate={!reduceMotion ? { rotateZ: -360 } : undefined}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
        className={`absolute ${dims.ring2} rounded-full border border-[var(--border-subtle)] pointer-events-none`}
        style={{ transform: 'rotateX(68deg) rotateY(-18deg)' }}
      />

      {/* Sculpted 3D Sphere Core */}
      <motion.div
        animate={pulse && !reduceMotion ? { scale: [1, 1.04, 1], y: [0, -2, 0] } : undefined}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className={`relative ${dims.core} rounded-full flex items-center justify-center border border-[var(--border-strong)]`}
        style={{
          background:
            'radial-gradient(circle at 30% 28%, var(--glass-highlight) 0%, var(--surface-elevated) 55%, var(--surface-sunken) 100%)',
          boxShadow:
            '0 18px 38px -12px rgba(0, 0, 0, 0.55), inset 0 2px 4px rgba(255, 255, 255, 0.22), inset 0 -6px 14px rgba(0, 0, 0, 0.28)',
        }}
      >
        {center}
      </motion.div>
    </div>
  );
}
