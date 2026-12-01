import { type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

export interface CardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  variant?: 'glass' | 'solid' | 'glow';
  interactive?: boolean;
}

/**
 * Canonical Design System v2.0 card primitive: 16dp (p-4) padding, 20dp radius.
 */
export function Card({
  children,
  variant = 'glass',
  interactive = false,
  className = '',
  ...props
}: CardProps) {
  const baseClasses = 'rounded-[20px] p-4 transition-all duration-200 overflow-hidden';

  const variantClasses = {
    glass: 'glass border border-[var(--border-subtle)]',
    solid: 'glass-strong border border-[var(--border-strong)]',
    glow: 'glass-premium border border-[var(--border-strong)]',
  }[variant];

  return (
    <motion.div
      whileHover={interactive ? { y: -2 } : undefined}
      whileTap={interactive ? { scale: 0.99 } : undefined}
      className={`${baseClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
}
