import { useState, useEffect } from 'react';
import {
  Calendar,
  Heart,
  Keyboard,
  Palette,
  Sparkles,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';
import { Sheet } from '@/design-system/Sheet';
import { Button } from '@/design-system/Button';
import { Card } from '@/design-system/Card';

const SEEN_V2_KEY = 'onlyus.whats_new_v2_seen';

const V2_HIGHLIGHTS = [
  {
    icon: Heart,
    title: 'Instant QR & Mutual Pairing',
    desc: 'Connect privately with a 6-digit code, scannable QR, or deep link.',
  },
  {
    icon: Palette,
    title: '5 Curated Multi-Theme Modes',
    desc: 'Midnight, Warm Cream, Rose Velvet, Oceanic, and Emerald Nocturne.',
  },
  {
    icon: Calendar,
    title: 'Date Planner & Shared Notes',
    desc: 'Coordinate outings, shared grocery/dream lists, and anniversary countdowns.',
  },
  {
    icon: Keyboard,
    title: 'System-Wide Couple Keyboard',
    desc: 'Send stickers and quick love notes inside WhatsApp, Telegram, or any Android app.',
  },
  {
    icon: Smartphone,
    title: 'Android Home Screen Widget',
    desc: 'Keep your days together counter and partner status right on your home screen.',
  },
  {
    icon: ShieldCheck,
    title: 'Offline Outbox & Encrypted ZIP',
    desc: 'Messages queue safely offline and memories export anytime in one archive.',
  },
];

interface WhatsNewSheetProps {
  forceOpen?: boolean;
  onClose?: () => void;
}

export default function WhatsNewSheet({ forceOpen, onClose }: WhatsNewSheetProps) {
  const [isOpen, setIsOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (forceOpen) return true;
    try {
      return !localStorage.getItem(SEEN_V2_KEY);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (forceOpen) {
      const timer = setTimeout(() => setIsOpen(true), 0);
      return () => clearTimeout(timer);
    }
  }, [forceOpen]);

  const handleDismiss = () => {
    try {
      localStorage.setItem(SEEN_V2_KEY, 'true');
    } catch (err) {
      console.warn('Could not persist seen status:', err);
    }
    setIsOpen(false);
    onClose?.();
  };

  return (
    <Sheet open={isOpen} onClose={handleDismiss} title="What's New in ONLYUS">
      <div className="space-y-4 text-left">
        <div className="flex items-center justify-between gap-2 pb-1">
          <p className="text-xs text-[var(--text-secondary)]">
            A private space crafted for meaningful connection.
          </p>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[11px] font-semibold shrink-0">
            <Sparkles className="h-3 w-3" /> Latest
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[54vh] overflow-y-auto no-scrollbar pr-0.5">
          {V2_HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Card key={idx} variant="sunken" className="p-3 flex items-start gap-2.5">
                <div className="h-8 w-8 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-semibold text-[var(--text-primary)] mb-0.5 leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{item.desc}</p>
                </div>
              </Card>
            );
          })}
        </div>

        <Button variant="primary" size="lg" onClick={handleDismiss} className="w-full">
          Continue to ONLYUS
        </Button>
      </div>
    </Sheet>
  );
}
