import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

interface ScreenHeaderProps {
  title: ReactNode;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  hideBackOnDesktop?: boolean;
  sticky?: boolean;
}

/**
 * Canonical 56dp (h-14) fixed-zone header bar with safe-area top inset.
 * Uses solid surface canvas so scrolled content never bleeds behind the header.
 */
export function ScreenHeader({
  title,
  subtitle,
  left,
  right,
  onBack,
  backLabel = 'Back',
  hideBackOnDesktop = false,
  sticky = true,
}: ScreenHeaderProps) {
  return (
    <header
      style={{ zIndex: 'var(--z-bars)' }}
      className={`${sticky ? 'sticky top-0' : ''} w-full bg-[var(--surface-canvas)] border-b border-[var(--border-subtle)] pt-[env(safe-area-inset-top)]`}
    >
      <div className="max-w-6xl mx-auto h-14 px-4 md:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {left ??
            (onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={backLabel}
                className={`${hideBackOnDesktop ? 'md:hidden ' : ''}min-h-[44px] min-w-[44px] -ml-1.5 rounded-[12px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-sunken)] transition-colors`}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : null)}
          <div className="min-w-0 text-left">
            <div className="text-base font-semibold tracking-tight text-[var(--text-primary)] truncate leading-tight">
              {title}
            </div>
            {subtitle && (
              <div className="text-[11px] text-[var(--text-muted)] truncate leading-tight mt-0.5">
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
