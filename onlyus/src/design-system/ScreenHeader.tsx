import type { ReactNode } from 'react';

interface ScreenHeaderProps {
  title: ReactNode;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  sticky?: boolean;
}

/**
 * Canonical 56dp (h-14) fixed-zone header bar with safe-area top inset.
 * Title aligns left; 1 to 2 actions align right with minimum 44x44dp targets.
 */
export function ScreenHeader({ title, subtitle, left, right, sticky = true }: ScreenHeaderProps) {
  return (
    <header
      style={{ zIndex: 'var(--z-bars)' }}
      className={`${sticky ? 'sticky top-0' : ''} w-full bg-[var(--surface-canvas)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top)]`}
    >
      <div className="max-w-5xl mx-auto h-14 px-4 md:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {left}
          <div className="min-w-0">
            <div className="text-base font-semibold tracking-tight text-[var(--text-primary)] truncate leading-tight">
              {title}
            </div>
            {subtitle && (
              <div className="text-[11px] text-[var(--text-muted)] truncate leading-tight">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        {right && <div className="flex items-center gap-1.5 shrink-0">{right}</div>}
      </div>
    </header>
  );
}
