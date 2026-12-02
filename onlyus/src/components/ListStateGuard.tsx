import { AlertCircle, Link2, RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { COPY } from '@/copy';
import { Card } from '@/design-system/Card';
import { Skeleton } from '@/design-system/Skeleton';

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return online;
}

export interface ListStateBannerProps {
  error?: string | null;
  onRetry?: () => void;
  showUnpaired?: boolean;
  paired?: boolean;
}

export function ListStateBanner({
  error,
  onRetry,
  showUnpaired = false,
  paired = true,
}: ListStateBannerProps) {
  const online = useOnlineStatus();

  if (online && !error && !(showUnpaired && !paired)) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      {!online && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--surface-elevated)] border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2.5"
        >
          <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="flex-1 leading-snug">{COPY.listStates.offlineBanner}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-strong)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-[var(--text-danger)]" />
            <span className="leading-snug">{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--accent-primary)] flex items-center gap-1.5 shrink-0 hover:border-[var(--border-strong)] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {COPY.listStates.retryAction}
            </button>
          )}
        </div>
      )}

      {showUnpaired && !paired && (
        <Card variant="glass" className="p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
              <span>{COPY.listStates.partnerNotPairedTitle}</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
              {COPY.listStates.partnerNotPairedDesc}
            </p>
          </div>
          <Link
            to="/profile"
            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-primary)] text-xs font-semibold flex items-center shrink-0"
          >
            Pair
          </Link>
        </Card>
      )}
    </div>
  );
}

export interface ListSkeletonProps {
  variant?: 'list' | 'grid' | 'cards';
  count?: number;
}

export function ListSkeleton({ variant = 'list', count = 3 }: ListSkeletonProps) {
  const items = Array.from({ length: count }, (_, idx) => idx);

  if (variant === 'grid') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" aria-busy="true" aria-label="Loading items">
        {items.map((idx) => (
          <Skeleton key={idx} rounded="card" className="aspect-square w-full" />
        ))}
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading items">
        {items.map((idx) => (
          <Skeleton key={idx} rounded="card" className="h-28 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading items">
      {items.map((idx) => (
        <Skeleton key={idx} rounded="default" className="h-16 w-full" />
      ))}
    </div>
  );
}
