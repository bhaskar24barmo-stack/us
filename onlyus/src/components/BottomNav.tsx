import { motion } from 'framer-motion';
import { Home, Image, Menu, MessageCircleHeart, Heart } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { useAppStore } from '@/stores/useAppStore';

const TABS = [
  { path: '/home', label: 'Home', icon: Home },
  { path: '/chats', label: 'Chats', icon: MessageCircleHeart },
  { path: '/gallery', label: 'Memories', icon: Image },
  { path: '/us', label: 'Us', icon: Heart },
  { path: '/more', label: 'More', icon: Menu },
];

export default function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const role = useAppStore((s) => s.currentUserRole ?? 'me');
  const myId = useAppStore((s) => s.profiles[role].id);
  const unreadChats = useAppStore(
    (s) => s.messages.filter((m) => m.sender_id !== myId && !m.read_at && !m.deleted_at).length
  );

  return (
    <nav
      aria-label="Main navigation"
      style={{ zIndex: 'var(--z-bars)' }}
      className="md:hidden fixed bottom-0 inset-x-0 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]/95 backdrop-blur-md"
    >
      <div className="mx-auto max-w-[480px] h-16 px-2 grid grid-cols-5 items-center pb-[env(safe-area-inset-bottom)] box-content">
        {TABS.map((tab) => {
          const active =
            pathname === tab.path ||
            (tab.path === '/home' && pathname === '/') ||
            (tab.path === '/chats' && pathname === '/calls') ||
            (tab.path === '/gallery' && pathname === '/memories') ||
            (tab.path === '/us' &&
              (pathname === '/countdowns' ||
                pathname === '/bucket-list' ||
                pathname === '/journal' ||
                pathname === '/dates' ||
                pathname === '/notes')) ||
            (tab.path === '/more' &&
              (pathname === '/profile' ||
                pathname === '/settings/security' ||
                pathname === '/design-lab' ||
                pathname === '/privacy'));
          const Icon = tab.icon;

          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => {
                void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
                navigate(tab.path);
              }}
              aria-label={tab.label}
              aria-current={active ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center h-12 min-w-[44px] rounded-[12px] transition-colors"
            >
              {active && (
                <motion.span
                  layoutId="nav-active-pill"
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-x-1.5 inset-y-1 rounded-[12px] bg-[var(--accent-soft)]"
                />
              )}
              <div className="relative z-10 flex flex-col items-center gap-0.5">
                <Icon
                  className={`h-5 w-5 transition-colors ${
                    active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                />
                <span
                  className={`text-[11px] leading-none font-medium ${
                    active ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {tab.label}
                </span>
              </div>
              {tab.path === '/chats' && unreadChats > 0 && (
                <span className="absolute top-1 right-3 z-20 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent-primary)] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadChats}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
