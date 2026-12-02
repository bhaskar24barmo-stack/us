import { ArrowLeft, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { COPY } from '@/copy';
import { Card } from '@/design-system/Card';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { APP_VERSION, DESIGN_VERSION } from '@/design-system/tokens';

export default function PrivacyPage() {
  const navigate = useNavigate();

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">{COPY.privacy.title}</span>}
        left={
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={COPY.actions.back}
            className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-2xl glass flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        }
      />

      <div className="max-w-2xl mx-auto px-4 md:px-8 pt-4 space-y-4">
        <Card variant="glow" className="p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-[var(--accent-primary)]">
            <Shield className="h-5 w-5 shrink-0" />
            <h1 className="text-base font-semibold text-[var(--text-primary)]">
              {COPY.appName} &middot; {COPY.privacy.title}
            </h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {COPY.privacy.desc}
          </p>
          <ul className="space-y-2.5 text-xs text-[var(--text-muted)] leading-relaxed list-disc pl-4">
            {COPY.privacy.summaryBullets.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums pt-2 border-t border-[var(--border-subtle)]">
            App v{APP_VERSION} &middot; Design System v{DESIGN_VERSION}
          </p>
        </Card>
      </div>
    </div>
  );
}
