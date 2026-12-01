import { ArrowLeft, Heart, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/design-system/Button';
import { Card } from '@/design-system/Card';
import { Input } from '@/design-system/Input';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Skeleton } from '@/design-system/Skeleton';
import { DESIGN_VERSION, THEME_META, type ResolvedTheme } from '@/design-system/tokens';

const THEMES: ResolvedTheme[] = ['dark', 'cream', 'rose', 'ocean', 'emerald'];

export default function DesignLabPage() {
  const navigate = useNavigate();

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Design Lab</span>}
        subtitle={`ONLYUS Design System v${DESIGN_VERSION}`}
        left={
          <button
            type="button"
            onClick={() => navigate('/more')}
            aria-label="Back to More"
            className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        }
      />

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <p className="text-xs text-[var(--text-muted)]">
          Side-by-side parity inspection of Design System v{DESIGN_VERSION} surfaces, buttons, inputs, chips, skeletons, and chat bubbles across all 5 themes.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {THEMES.map((themeId) => (
            <section
              key={themeId}
              data-theme={themeId}
              className="rounded-[20px] p-4 border border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--text-primary)] space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-serif-love text-xl text-[var(--text-primary)]">
                    {THEME_META[themeId].label}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)]">
                    data-theme=&quot;{themeId}&quot;
                  </div>
                </div>
                <span
                  className="h-6 w-6 rounded-full border border-[var(--border-strong)]"
                  style={{ background: THEME_META[themeId].swatch }}
                />
              </div>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Heart className="h-3.5 w-3.5 text-[var(--accent-primary)] fill-[var(--accent-primary)]" /> Days Together
                  </span>
                  <span className="text-xs font-serif-love tabular-nums text-[var(--text-primary)]">428</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="primary" size="sm" haptic={false}>
                    Primary
                  </Button>
                  <Button variant="secondary" size="sm" haptic={false}>
                    Soft
                  </Button>
                  <Button variant="ghost" size="sm" haptic={false}>
                    Ghost
                  </Button>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-3 py-1 rounded-full text-[11px] bg-[var(--accent-soft)] border border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" /> Loved
                  </span>
                  <span className="px-3 py-1 rounded-full text-[11px] surface-sunken text-[var(--text-secondary)]">
                    Calm
                  </span>
                </div>
                <Input label="Couple Note" placeholder="Write something gentle..." />
                <div className="space-y-1.5 pt-1">
                  <div
                    className="ml-auto max-w-[78%] rounded-[20px] rounded-br-[6px] px-3 py-2 text-xs"
                    style={{ background: 'var(--bubble-mine)', color: 'var(--bubble-text-mine)' }}
                  >
                    Miss you tonight
                  </div>
                  <div
                    className="mr-auto max-w-[78%] rounded-[20px] rounded-bl-[6px] px-3 py-2 text-xs border border-[var(--border-subtle)]"
                    style={{ background: 'var(--bubble-theirs)', color: 'var(--bubble-text-theirs)' }}
                  >
                    On my way home
                  </div>
                </div>
                <Skeleton className="h-4 w-2/3" />
              </Card>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
