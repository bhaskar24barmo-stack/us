import { type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

export interface CardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  variant?: 'glass' | 'solid' | 'glow' | 'surface' | 'elevated' | 'outline' | 'sunken';
  interactive?: boolean;
}

/**
 * Canonical Design System card primitive: 16dp (p-4) padding, 16px surface radius, single elevation border/shadow.
 */
export function Card({
  children,
  variant = 'surface',
  interactive = false,
  className = '',
  ...props
}: CardProps) {
  const baseClasses = 'rounded-[16px] p-4 transition-colors duration-150 overflow-hidden';

  const variantClasses: Record<NonNullable<CardProps['variant']>, string> = {
    surface: 'surface-card',
    elevated: 'bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--card-shadow)]',
    outline: 'bg-transparent border border-[var(--border-subtle)]',
    sunken: 'surface-sunken',
    glass: 'surface-card',
    solid: 'bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--card-shadow)]',
    glow: 'bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--card-shadow)]',
  };

  return (
    <motion.div
      whileHover={interactive ? { y: -1 } : undefined}
      whileTap={interactive ? { scale: 0.99 } : undefined}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`${baseClasses} ${variantClasses[variant]} ${interactive ? 'hover:border-[var(--border-strong)]' : ''} ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
}
