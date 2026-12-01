import { type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';

export interface CardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  variant?: 'glass' | 'solid' | 'glow';
  interactive?: boolean;
}

export function Card({
  children,
  variant = 'glass',
  interactive = false,
  className = '',
  ...props
}: CardProps) {
  const baseClasses = 'rounded-[24px] p-5 transition-all duration-200 overflow-hidden';

  const variantClasses = {
    glass: 'glass border border-[var(--border-subtle)]',
    solid: 'glass-strong border border-[var(--border-strong)]',
    glow: 'glass-premium border border-rose-500/35',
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
