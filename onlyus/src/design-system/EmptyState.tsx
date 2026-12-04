import { motion } from 'framer-motion';
import { type ReactNode } from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon = '💌',
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={`flex flex-col items-center justify-center p-8 text-center surface-card rounded-[16px] space-y-3.5 my-4 ${className}`}
    >
      <div className="h-12 w-12 rounded-[14px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center justify-center text-2xl select-none text-[var(--accent-primary)]">
        {icon}
      </div>
      <div className="space-y-1 max-w-xs">
        <h4 className="text-base font-semibold text-[var(--text-primary)]">{title}</h4>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </motion.div>
  );
}
