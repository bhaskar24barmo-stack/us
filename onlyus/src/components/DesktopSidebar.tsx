import {
  Camera,
  Heart,
  Home,
  Image,
  Menu,
  MessageCircleHeart,
  Palette,
  Phone,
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

export default function DesktopSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { currentUserRole, profiles, messages, settings, updateSettings } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];
  const partner = profiles[role === 'me' ? 'partner' : 'me'];
  const unreadChats = messages.filter((m) => m.sender_id !== me.id && !m.read_at && !m.deleted_at).length;

  return (
    <aside
      aria-label="Desktop navigation"
      className="hidden md:flex w-64 lg:w-72 shrink-0 flex-col justify-between p-4 border-r border-[var(--glass-border)] bg-black/20 backdrop-blur-2xl select-none"
    >
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-2 pt-1">
          <div className="h-10 w-10 rounded-2xl bg-love-gradient flex items-center justify-center shadow-glow-pink border border-white/20 shrink-0">
            <Heart className="h-5 w-5 text-white fill-white" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold tracking-tight leading-none">ONLYUS</div>
            <div className="text-[11px] opacity-60 truncate mt-1">
              {me.display_name} &amp; {partner.display_name}
            </div>
          </div>
        </div>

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
                (pathname === '/profile' || pathname === '/settings/security'));
            const Icon = item.icon;

            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all min-h-[44px] ${
                  active
                    ? 'bg-love-gradient text-white shadow-glow-pink font-semibold'
                    : 'opacity-75 hover:opacity-100 hover:bg-white/8'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.path === '/chats' && unreadChats > 0 && (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                      active ? 'bg-white text-rose-600' : 'bg-rose-glow text-white'
                    }`}
                  >
                    {unreadChats}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Theme Switcher & Profile */}
      <div className="space-y-3 pt-4 border-t border-[var(--glass-border)]">
        <div className="px-2 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider opacity-60">
            <span className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5" /> Theme
            </span>
            <span>{THEME_META[settings.themeMode === 'auto' || settings.themeMode === 'light' ? 'dark' : settings.themeMode]?.label ?? 'Midnight'}</span>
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
                  className={`h-7 flex-1 rounded-full border-2 transition-transform ${
                    active ? 'border-white scale-105 shadow-md' : 'border-white/20 opacity-75 hover:opacity-100'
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
          className="w-full glass rounded-2xl p-2.5 flex items-center gap-3 hover:bg-white/10 transition-colors text-left"
        >
          <AvatarBubble profile={me} size="sm" showOnline />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{me.display_name}</div>
            <div className="text-[10px] opacity-60 truncate">Profile &amp; Appearance</div>
          </div>
        </button>
      </div>
    </aside>
  );
}
