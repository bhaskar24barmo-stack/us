import { useReducedMotion } from 'framer-motion';
import { type ReactNode, useState } from 'react';
import { useAppStore } from '@/stores/useAppStore';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Refined 3D hero card with subtle tactile pointer perspective and hairline specular highlight.
 * Automatically disables 3D tilt when reduced motion is enabled.
 */
export default function TiltCard({ children, className = '' }: TiltCardProps) {
  const sysReduced = useReducedMotion();
  const override = useAppStore((s) => s.settings.reducedMotionOverride);
  const disableTilt = Boolean(sysReduced || override);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 25, active: false });

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (disableTilt || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 4.5,
      ry: (px - 0.5) * 5.5,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  }

  function handleLeave() {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 25, active: false });
  }

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative overflow-hidden transition-transform duration-300 ease-out will-change-transform ${className}`}
      style={
        disableTilt
          ? undefined
          : {
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(${tilt.active ? 4 : 0}px)`,
              transformStyle: 'preserve-3d',
            }
      }
    >
      {!disableTilt && (
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.55 : 0.18,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, var(--glass-highlight), transparent 62%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
