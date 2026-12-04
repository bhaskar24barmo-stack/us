import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Camera,
  CheckSquare,
  Heart,
  Home,
  Image,
  Lock,
  MessageCircleHeart,
  NotebookPen,
  Palette,
  Phone,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { THEME_META, type ThemeMode } from '@/design-system/tokens';
import { useAppStore } from '@/stores/useAppStore';

interface CommandItem {
  id: string;
  label: string;
  group: 'Navigate' | 'Themes';
  keywords: string;
  icon: typeof Home;
  action: () => void;
}

export default function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      onClose();
    };
    const setTheme = (themeMode: ThemeMode) => () => {
      updateSettings({ themeMode });
      onClose();
    };

    const navItems: CommandItem[] = [
      { id: 'home', label: 'Home Workspace', group: 'Navigate', keywords: 'dashboard pulse mood', icon: Home, action: go('/home') },
      { id: 'chats', label: 'Private Chat', group: 'Navigate', keywords: 'messages voice notes polls', icon: MessageCircleHeart, action: go('/chats') },
      { id: 'gallery', label: 'Memories & Gallery', group: 'Navigate', keywords: 'photos videos lightbox', icon: Image, action: go('/gallery') },
      { id: 'us', label: 'Couple Hub', group: 'Navigate', keywords: 'pair code timeline', icon: Heart, action: go('/us') },
      { id: 'camera', label: 'Camera Snap', group: 'Navigate', keywords: 'photo video capture', icon: Camera, action: go('/camera') },
      { id: 'calls', label: 'Voice & Video Calls', group: 'Navigate', keywords: 'call ring audio', icon: Phone, action: go('/calls') },
      { id: 'countdowns', label: 'Countdowns', group: 'Navigate', keywords: 'anniversary events', icon: Calendar, action: go('/countdowns') },
      { id: 'bucket', label: 'Bucket List', group: 'Navigate', keywords: 'dreams goals', icon: CheckSquare, action: go('/bucket-list') },
      { id: 'journal', label: 'Shared Journal', group: 'Navigate', keywords: 'letters entries', icon: NotebookPen, action: go('/journal') },
      { id: 'dates', label: 'Date Planner', group: 'Navigate', keywords: 'ideas tonight', icon: Sparkles, action: go('/dates') },
      { id: 'notes', label: 'Love Notes & Lists', group: 'Navigate', keywords: 'sticky memos', icon: StickyNote, action: go('/notes') },
      { id: 'profile', label: 'Profile & Appearance', group: 'Navigate', keywords: 'avatar character studio', icon: User, action: go('/profile') },
      { id: 'security', label: 'Privacy & Lock Screen', group: 'Navigate', keywords: 'pin biometric security', icon: Lock, action: go('/settings/security') },
      { id: 'design-lab', label: 'Design System Lab', group: 'Navigate', keywords: 'themes preview v2', icon: Palette, action: go('/design-lab') },
      { id: 'more', label: 'All Settings', group: 'Navigate', keywords: 'backup export language', icon: Settings, action: go('/more') },
    ];

    const themeItems: CommandItem[] = (['dark', 'cream', 'rose', 'ocean', 'emerald'] as const).map((id) => ({
      id: `theme-${id}`,
      label: `Theme: ${THEME_META[id].label}`,
      group: 'Themes',
      keywords: `color appearance mode ${id} ${THEME_META[id].label}`,
      icon: Palette,
      action: setTheme(id),
    }));

    return [...navItems, ...themeItems];
  }, [navigate, onClose, updateSettings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.keywords.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  const handleClose = () => {
    setQuery('');
    setActiveIdx(0);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      filtered[activeIdx].action();
      setQuery('');
      setActiveIdx(0);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start justify-center pt-[14vh] px-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            role="dialog"
            aria-label="Quick navigation"
            className="w-full max-w-lg rounded-[16px] bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--card-shadow)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
              <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                placeholder="Jump to a space, setting, or theme..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none border-0"
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded-[6px] surface-sunken text-[var(--text-muted)] font-mono">
                ESC
              </kbd>
            </div>

            <div className="max-h-[54vh] overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching spaces or themes.
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={item.action}
                      className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[12px] text-left text-sm transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                        <span className="font-medium">{item.label}</span>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        {item.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
