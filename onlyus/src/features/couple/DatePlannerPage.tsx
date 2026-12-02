import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Heart,
  MapPin,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
} from 'lucide-react';
import { ListStateBanner } from '@/components/ListStateGuard';
import RealEmoji from '@/components/RealEmoji';
import { Card } from '@/design-system/Card';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Sheet } from '@/design-system/Sheet';
import { useAppStore } from '@/stores/useAppStore';

interface DatePlan {
  id: string;
  title: string;
  date: string;
  time?: string;
  location?: string;
  category: 'dinner' | 'movie' | 'getaway' | 'cozy' | 'adventure';
  status: 'idea' | 'planned' | 'completed';
  notes?: string;
  created_at: string;
}

const STORAGE_KEY = 'onlyus.dates.v1';
const COUNTDOWNS_STORAGE_KEY = 'onlyus.countdowns.v1';

const INITIAL_DATES: DatePlan[] = [
  {
    id: 'd1',
    title: 'Candlelight Italian Dinner',
    date: '2026-12-05',
    time: '8:00 PM',
    location: 'Ristorante Bella Luna',
    category: 'dinner',
    status: 'planned',
    notes: 'Order the truffle pasta and share dessert',
    created_at: new Date().toISOString(),
  },
  {
    id: 'd2',
    title: 'Stargazing Blanket Picnic',
    date: '2026-12-12',
    time: '9:30 PM',
    location: 'Hilltop Overlook',
    category: 'adventure',
    status: 'idea',
    notes: 'Bring hot cocoa and our favorite playlist',
    created_at: new Date().toISOString(),
  },
  {
    id: 'd3',
    title: 'Cozy Movie Marathon',
    date: '2026-11-20',
    time: '7:00 PM',
    location: 'Living room',
    category: 'cozy',
    status: 'completed',
    notes: 'Popcorn and classic films',
    created_at: new Date().toISOString(),
  },
];

const CATEGORY_EMOJI: Record<DatePlan['category'], string> = {
  dinner: '🍷',
  movie: '🎬',
  getaway: '✈️',
  cozy: '🛋️',
  adventure: '⛰️',
};

function syncPlannedDateToCountdown(plan: DatePlan) {
  if (plan.status !== 'planned' || !plan.date) return;
  try {
    const existing = JSON.parse(localStorage.getItem(COUNTDOWNS_STORAGE_KEY) || '[]') as Array<{
      id: string;
      title: string;
      targetAt: string;
      target_at?: string;
      emoji: string;
      repeatYearly: boolean;
    }>;
    const countdownId = `date-${plan.id}`;
    if (!existing.some((c) => c.id === countdownId)) {
      const next = [
        ...existing,
        {
          id: countdownId,
          title: plan.title,
          targetAt: plan.date.slice(0, 10),
          target_at: plan.date.slice(0, 10),
          emoji: CATEGORY_EMOJI[plan.category] || '💖',
          repeatYearly: false,
        },
      ];
      localStorage.setItem(COUNTDOWNS_STORAGE_KEY, JSON.stringify(next));
    }
    const [y, m, d] = plan.date.slice(0, 10).split('-').map(Number);
    if (y && m && d) {
      const atNine = new Date(y, m - 1, d, 9, 0, 0);
      if (atNine.getTime() > Date.now()) {
        void LocalNotifications.schedule({
          notifications: [
            {
              id: Math.abs(plan.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)) % 2147483647,
              title: 'Upcoming Date Today',
              body: plan.location ? `${plan.title} at ${plan.location}` : plan.title,
              schedule: { at: atNine },
            },
          ],
        }).catch(() => {});
      }
    }
  } catch {
    // ignore storage or web permission errors
  }
}

export default function DatePlannerPage() {
  const navigate = useNavigate();
  const { profiles, currentUserRole, pushNotification } = useAppStore();
  const partnerName = profiles[currentUserRole === 'me' ? 'partner' : 'me'].display_name;

  const [dates, setDates] = useState<DatePlan[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as DatePlan[]) : INITIAL_DATES;
    } catch {
      return INITIAL_DATES;
    }
  });

  const [activeTab, setActiveTab] = useState<'all' | 'planned' | 'idea' | 'completed'>('all');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<DatePlan['category']>('dinner');
  const [notes, setNotes] = useState('');

  const saveDates = (newDates: DatePlan[]) => {
    setDates(newDates);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newDates));
    } catch (err) {
      console.warn('Could not save dates:', err);
    }
  };

  const handleAddDate = () => {
    if (!title.trim()) return;
    const newPlan: DatePlan = {
      id: `date-${Date.now()}`,
      title: title.trim(),
      date: date || new Date().toISOString().split('T')[0],
      time: time.trim() || undefined,
      location: location.trim() || undefined,
      category,
      status: date ? 'planned' : 'idea',
      notes: notes.trim() || undefined,
      created_at: new Date().toISOString(),
    };

    saveDates([newPlan, ...dates]);
    if (newPlan.status === 'planned') {
      syncPlannedDateToCountdown(newPlan);
      pushNotification('love_note', 'Date planned', `${newPlan.title} added to Countdowns.`);
    }
    setTitle('');
    setDate('');
    setTime('');
    setLocation('');
    setCategory('dinner');
    setNotes('');
    setIsAddOpen(false);
  };

  const toggleStatus = (id: string) => {
    const updated = dates.map((d) => {
      if (d.id !== id) return d;
      const nextStatus: DatePlan['status'] = d.status === 'completed' ? 'planned' : 'completed';
      const nextPlan = { ...d, status: nextStatus };
      if (nextStatus === 'planned') {
        syncPlannedDateToCountdown(nextPlan);
      }
      return nextPlan;
    });
    saveDates(updated);
  };

  const deleteDate = (id: string) => {
    saveDates(dates.filter((d) => d.id !== id));
  };

  const filteredDates = dates.filter((d) => {
    if (activeTab === 'all') return true;
    return d.status === activeTab;
  });

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Date Planner</span>}
        subtitle={`Memories with ${partnerName}`}
        left={
          <button
            type="button"
            onClick={() => navigate('/us')}
            aria-label="Back to Us"
            className="min-h-[44px] min-w-[44px] rounded-[12px] surface-card flex items-center justify-center text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        }
        right={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="min-h-[44px] px-3.5 rounded-[12px] flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> New Date
          </Button>
        }
      />

      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        <ListStateBanner />

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(['all', 'planned', 'idea', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`min-h-[44px] px-4 rounded-full text-xs font-semibold capitalize transition-colors border shrink-0 ${
                activeTab === tab
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                  : 'surface-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Dates List */}
        {filteredDates.length === 0 ? (
          <Card className="py-10">
            <EmptyState
              icon="🥂"
              title="No dates planned yet"
              description="Dream up your next romantic outing or cozy night in together."
              actionLabel="Plan a Date"
              onAction={() => setIsAddOpen(true)}
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredDates.map((plan) => (
              <Card
                key={plan.id}
                variant={plan.status === 'completed' ? 'glass' : 'glow'}
                className={`text-left transition-opacity ${
                  plan.status === 'completed' ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleStatus(plan.id)}
                    aria-label="Toggle date status"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
                  >
                    {plan.status === 'completed' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 text-[var(--text-muted)]" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5 pt-1.5">
                    <div className="flex items-center gap-2">
                      <RealEmoji emoji={CATEGORY_EMOJI[plan.category]} size={18} />
                      <h3
                        className={`font-semibold text-sm text-[var(--text-primary)] truncate ${
                          plan.status === 'completed' ? 'line-through text-[var(--text-muted)]' : ''
                        }`}
                      >
                        {plan.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      {plan.date && (
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                          {new Date(plan.date).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      )}
                      {plan.time && (
                        <span className="flex items-center gap-1 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-amber-400" />
                          {plan.time}
                        </span>
                      )}
                      {plan.location && (
                        <span className="flex items-center gap-1 truncate max-w-[180px]">
                          <MapPin className="h-3.5 w-3.5 text-sky-400" />
                          {plan.location}
                        </span>
                      )}
                    </div>

                    {plan.notes && (
                      <p className="text-xs text-[var(--text-secondary)] italic surface-sunken rounded-[12px] p-2.5 mt-1">
                        &ldquo;{plan.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => deleteDate(plan.id)}
                    aria-label="Delete date plan"
                    className="min-h-[44px] min-w-[44px] rounded-[12px] text-[var(--text-muted)] hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Add Date Sheet */}
      <Sheet open={isAddOpen} onClose={() => setIsAddOpen(false)} title="Plan a Date">
        <div className="space-y-4 pt-2 text-left">
          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Date Title</label>
            <input
              type="text"
              placeholder="e.g. Sunset beach walk & gelato"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[12px] surface-sunken text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[12px] surface-sunken text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Time</label>
              <input
                type="text"
                placeholder="e.g. 7:30 PM"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[12px] surface-sunken text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Location</label>
            <input
              type="text"
              placeholder="e.g. Skyline Lounge"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[12px] surface-sunken text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Category</label>
            <div className="grid grid-cols-5 gap-1.5">
              {(['dinner', 'movie', 'cozy', 'adventure', 'getaway'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`py-2 px-1 rounded-[12px] text-center text-xs font-medium border transition-all flex flex-col items-center gap-1 ${
                    category === cat
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'surface-card text-[var(--text-muted)]'
                  }`}
                >
                  <RealEmoji emoji={CATEGORY_EMOJI[cat]} size={16} />
                  <span className="capitalize text-[10px]">{cat}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-1">Notes</label>
            <textarea
              placeholder="What to bring, reservation info, or surprise plans..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full p-3 rounded-[12px] surface-sunken text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
          </div>

          <Button
            variant="primary"
            onClick={handleAddDate}
            disabled={!title.trim()}
            className="w-full min-h-[48px] mt-2 font-semibold flex items-center justify-center gap-2"
          >
            <Heart className="h-4 w-4 fill-current" /> Save Date
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
