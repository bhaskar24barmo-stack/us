export interface SkeletonProps {
  className?: string;
  rounded?: 'full' | 'card' | 'pill' | 'default';
}

export function Skeleton({ className = 'h-4 w-full', rounded = 'default' }: SkeletonProps) {
  const roundedClasses = {
    full: 'rounded-full',
    card: 'rounded-[16px]',
    pill: 'rounded-full',
    default: 'rounded-[12px]',
  }[rounded];

  return (
    <div
      className={`shimmer-bg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] ${roundedClasses} ${className}`}
    />
  );
}
