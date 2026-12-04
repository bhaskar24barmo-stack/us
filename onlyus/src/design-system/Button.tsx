import { motion, type HTMLMotionProps } from 'framer-motion';
import { type ReactNode } from 'react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  haptic?: boolean;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  haptic = true,
  disabled,
  className = '',
  onClick,
  ...props
}: ButtonProps) {
  const baseClasses =
    'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 disabled:pointer-events-none';

  const sizeClasses = {
    sm: 'text-xs px-3.5 py-2 rounded-[12px] min-h-[44px] min-w-[44px]',
    md: 'text-sm px-4 py-2.5 rounded-[12px] min-h-[44px] min-w-[44px]',
    lg: 'text-[15px] px-5 py-3 rounded-[12px] min-h-[48px] min-w-[48px]',
  }[size];

  const variantClasses = {
    primary:
      'bg-[var(--accent-primary)] text-white shadow-sm hover:brightness-110 active:brightness-95',
    secondary:
      'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] hover:border-[var(--accent-primary)]/40',
    ghost:
      'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-sunken)]',
    danger:
      'bg-[var(--accent-soft)] text-[var(--text-danger)] border border-[var(--semantic-danger)]/35 hover:brightness-110',
  }[variant];

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    if (haptic) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    }
    onClick?.(e);
  };

  return (
    <motion.button
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      disabled={disabled || loading}
      onClick={handleClick}
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
          <span>Please wait...</span>
        </span>
      ) : (
        children
      )}
    </motion.button>
  );
}
