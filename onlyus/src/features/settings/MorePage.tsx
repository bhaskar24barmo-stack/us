import {
  Archive,
  Bell,
  Bug,
  ChevronRight,
  Info,
  Lock,
  Palette,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AvatarBubble from '@/components/AvatarBubble';
import WhatsNewSheet from '@/components/WhatsNewSheet';
import { COPY } from '@/copy';
import { Button } from '@/design-system/Button';
import { Sheet } from '@/design-system/Sheet';
import { APP_VERSION, DESIGN_VERSION } from '@/design-system/tokens';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { isSupabaseConfigured } from '@/lib/supabase';
import { exportCoupleDataToZip } from '@/services/backupExport';
import { useAppStore } from '@/stores/useAppStore';

export default function MorePage({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const navigate = useNavigate();
  const { currentUserRole, profiles, settings, messages, calls } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const [diagCopied, setDiagCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  async function handleExport() {
    setIsExporting(true);
    try {
      await exportCoupleDataToZip(useAppStore.getState());
    } catch (err) {
      console.warn('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  }

  function copyDiagnosticReport() {
    const bundle = {
      app: 'ONLYUS',
      appVersion: APP_VERSION,
      designVersion: DESIGN_VERSION,
      timestamp: new Date().toISOString(),
      platform: navigator.userAgent,
      supabaseConfigured: isSupabaseConfigured,
      theme: settings.themeMode,
      messageCount: messages.length,
      callCount: calls.length,
      online: navigator.onLine,
    };
    void navigator.clipboard?.writeText(JSON.stringify(bundle, null, 2));
    setDiagCopied(true);
    setTimeout(() => setDiagCopied(false), 2200);
  }

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader title={<span className="font-serif-love text-2xl">More</span>} />

      <div className="max-w-5xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Profile Hero */}
          <div className="lg:col-span-5 space-y-4">
            <Link
              to="/profile"
              className="surface-card rounded-[16px] p-4 flex items-center justify-between gap-4 hover:border-[var(--border-strong)] transition-colors text-left"
            >
              <div className="flex items-center gap-4 min-w-0">
                <AvatarBubble profile={me} size="xl" showOnline />
                <div className="min-w-0">
                  <div className="font-serif-love text-2xl text-[var(--text-primary)] truncate leading-tight">
                    {me.display_name}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate mt-1">
                    {me.status_text || 'Customize appearance & aura'}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
            </Link>

            <div className="hidden lg:flex items-center justify-between px-1 text-xs text-[var(--text-muted)]">
              <span className="tabular-nums">
                App v{APP_VERSION} &middot; Design v{DESIGN_VERSION}
              </span>
              <Link
                to="/design-lab"
                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Theme Inspector</span>
              </Link>
            </div>
          </div>

          {/* Right Column: Settings List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="surface-card rounded-[16px] overflow-hidden text-left">
          <Link
            to="/profile"
            className="min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Palette className="h-5 w-5 text-[var(--accent-primary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Appearance</div>
                <div className="text-xs text-[var(--text-muted)] truncate">Theme, bubbles, aura</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </Link>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <Link
            to="/settings/security"
            className="min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Lock className="h-5 w-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Security</div>
                <div className="text-xs text-[var(--text-muted)] truncate">PIN, biometrics</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </Link>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={onOpenNotifications}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Bell className="h-5 w-5 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Notifications</div>
                <div className="text-xs text-[var(--text-muted)] truncate">Quiet hours &amp; alerts</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </button>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left disabled:opacity-50"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Archive className="h-5 w-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Backup</div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  {isExporting ? 'Packaging ZIP...' : 'Export archive'}
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </button>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Info className="h-5 w-5 text-[var(--accent-primary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">About</div>
                <div className="text-xs text-[var(--text-muted)] truncate tabular-nums">
                  App v{APP_VERSION} &middot; Design System v{DESIGN_VERSION}
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </button>

          <div className="ml-12 border-t border-[var(--border-subtle)] lg:hidden" />
          <Link
            to="/design-lab"
            className="min-h-[56px] px-4 py-3 flex lg:hidden items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Palette className="h-5 w-5 text-[var(--accent-secondary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Design Lab</div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  Inspect all 5 themes side-by-side
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </Link>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Shield className="h-5 w-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">{COPY.privacy.title}</div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  Private encryption, RLS &amp; account deletion
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </button>

          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={copyDiagnosticReport}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Bug className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Diagnostics</div>
                <div className="text-xs text-[var(--text-muted)] truncate">Copy system report</div>
              </div>
            </div>
            <span className="text-xs font-medium text-[var(--accent-primary)] shrink-0">
              {diagCopied ? 'Copied' : 'Copy'}
            </span>
          </button>
        </div>
          </div>
        </div>

        <WhatsNewSheet forceOpen={tourOpen} onClose={() => setTourOpen(false)} />

        <Sheet
          open={privacyOpen}
          onClose={() => setPrivacyOpen(false)}
          title={COPY.privacy.title}
        >
          <div className="space-y-4 text-left">
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {COPY.privacy.desc}
            </p>
            <ul className="space-y-2.5 text-xs text-[var(--text-muted)] leading-relaxed list-disc pl-4">
              {COPY.privacy.summaryBullets.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="pt-2 flex flex-col gap-2">
              <a
                href={COPY.privacy.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-full rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-4 flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              >
                Open Full Privacy Policy
              </a>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setPrivacyOpen(false);
                  navigate('/settings/security');
                }}
                className="w-full text-xs font-semibold"
              >
                {COPY.account.deleteTitle}
              </Button>
            </div>
          </div>
        </Sheet>
      </div>
    </div>
  );
}
