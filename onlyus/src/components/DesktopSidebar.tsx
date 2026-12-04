import {
  Camera,
  Heart,
  Home,
  Image,
  Menu,
  MessageCircleHeart,
  Palette,
  Phone,
  Search,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import AvatarBubble from '@/components/AvatarBubble';
import { THEME_META, type ThemeMode } from '@/design-system/tokens';
import { useAppStore } from '@/stores/useAppStore';

const NAV_ITEMS = [
  { path: '/home', label: 'Home', icon: Home },
  { path: '/chats', label: 'Private Chat', icon: MessageCircleHeart },
  { path: '/gallery', label: 'Memories', icon: Image },
  { path: '/us', label: 'Couple Hub', icon: Heart },
  { path: '/camera', label: 'Camera', icon: Camera },
  { path: '/calls', label: 'Voice & Video', icon: Phone },
  { path: '/more', label: 'More & Settings', icon: Menu },
];

const QUICK_THEMES: Array<Exclude<ThemeMode, 'auto'>> = [
  'dark',
  'cream',
  'rose',
  'ocean',
  'emerald',
];

export default function DesktopSidebar({
  onOpenCommandPalette,
}: {
  onOpenCommandPalette?: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { currentUserRole, profiles, messages, settings, updateSettings } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const partner = profiles[role === 'me' ? 'partner' : 'me'];
  const unreadChats = messages.filter(
    (m) => m.sender_id !== me.id && !m.read_at && !m.deleted_at
  ).length;

  return (
    <aside
      aria-label="Desktop navigation"
      className="hidden md:flex w-64 lg:w-72 shrink-0 flex-col justify-between p-4 border-r border-[var(--border-subtle)] bg-[var(--surface-sunken)] select-none"
    >
      <div className="space-y-5">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-[12px] bg-[var(--accent-primary)] flex items-center justify-center shrink-0 shadow-sm">
              <Heart className="h-4 w-4 text-white fill-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-serif-love italic tracking-tight leading-none text-[var(--text-primary)]">
                ONLYUS
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                {me.display_name} &amp; {partner.display_name}
              </div>
            </div>
          </div>

          <span
            className="flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
            title={`${partner.display_name} status`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                partner.online ? 'bg-[var(--semantic-success)]' : 'bg-[var(--text-muted)]'
              }`}
            />
            {partner.online ? 'Live' : 'Away'}
          </span>
        </div>

        {/* Quick Command Trigger */}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] surface-card text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors min-h-[44px]"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump...</span>
            </span>
            <kbd className="text-[10px] font-mono opacity-80 px-1.5 py-0.5 rounded-[6px] surface-sunken">
              Ctrl K
            </kbd>
          </button>
        )}

        {/* Navigation Links */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.path ||
              (item.path === '/home' && pathname === '/') ||
              (item.path === '/gallery' && pathname === '/memories') ||
              (item.path === '/us' &&
                (pathname === '/countdowns' ||
                  pathname === '/bucket-list' ||
                  pathname === '/journal' ||
                  pathname === '/dates' ||
                  pathname === '/notes')) ||
              (item.path === '/more' &&
                (pathname === '/settings/security' ||
                  pathname === '/design-lab' ||
                  pathname === '/privacy'));
            const Icon = item.icon;

            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[12px] text-[13px] transition-colors min-h-[44px] ${
                  active
                    ? 'bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-card)]/70 border border-transparent font-medium'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.path === '/chats' && unreadChats > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--accent-primary)] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {unreadChats}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Theme Switcher & Profile */}
      <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
        <div className="px-1 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5" /> Theme
            </span>
            <span>
              {THEME_META[
                settings.themeMode === 'auto' || settings.themeMode === 'light'
                  ? 'dark'
                  : settings.themeMode
              ]?.label ?? 'Midnight'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            {QUICK_THEMES.map((id) => {
              const active = settings.themeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateSettings({ themeMode: id })}
                  title={THEME_META[id].label}
                  aria-label={`Switch theme to ${THEME_META[id].label}`}
                  className={`h-6 flex-1 rounded-full border transition-all ${
                    active
                      ? 'border-[var(--text-primary)] scale-105 shadow-sm'
                      : 'border-[var(--border-subtle)] opacity-75 hover:opacity-100'
                  }`}
                  style={{ background: THEME_META[id].swatch }}
                />
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/profile')}
          aria-current={pathname === '/profile' ? 'page' : undefined}
          className={`w-full rounded-[12px] p-2.5 flex items-center gap-3 transition-colors text-left border ${
            pathname === '/profile'
              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)]/40'
              : 'surface-card hover:border-[var(--border-strong)]'
          }`}
        >
          <AvatarBubble profile={me} size="sm" showOnline />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
              {me.display_name}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] truncate">
              Profile &amp; Appearance
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}
