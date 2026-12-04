import {
  ArrowLeftRight,
  Bell,
  Check,
  ChevronRight,
  Download,
  Frame,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trees,
  Upload,
  Volume2,
  Waves,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AvatarBubble from '@/components/AvatarBubble';
import AvatarStudioModal from '@/components/AvatarStudioModal';
import CoupleBridgeCard from '@/components/CoupleBridgeCard';
import CoupleConnectionHub from '@/components/CoupleConnectionHub';
import TiltCard from '@/components/TiltCard';
import { Button } from '@/design-system/Button';
import { ScreenHeader } from '@/design-system/ScreenHeader';
import { Sheet } from '@/design-system/Sheet';
import { AURA_RINGS, FRAME_STYLES } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/authStore';
import { exportCoupleDataToZip } from '@/services/backupExport';
import { useAppStore } from '@/stores/useAppStore';
import type { AuraRingId, ChatThemeId, FrameStyleId, WallpaperId } from '@/types/models';

const CHAT_THEMES: Array<{ id: ChatThemeId; label: string; colors: string }> = [
  { id: 'rose-pink', label: 'Rose Velvet', colors: 'from-rose-500 to-violet-500' },
  { id: 'midnight-purple', label: 'Midnight Violet', colors: 'from-violet-600 to-indigo-700' },
  { id: 'ocean-blue', label: 'Oceanic Blue', colors: 'from-sky-500 to-indigo-600' },
  { id: 'amoled-black', label: 'Obsidian Pure', colors: 'from-zinc-800 to-zinc-950' },
  { id: 'sunset', label: 'Golden Sunset', colors: 'from-rose-500 to-amber-500' },
  { id: 'lavender-dream', label: 'Lavender Mist', colors: 'from-purple-400 to-fuchsia-500' },
];

const WALLPAPERS: Array<{ id: WallpaperId; label: string }> = [
  { id: 'constellation', label: 'Constellation' },
  { id: 'nebula', label: 'Nebula' },
  { id: 'hearts', label: 'Floating Hearts' },
  { id: 'minimal', label: 'Minimal' },
];

function ProSwitch({
  checked,
  onChange,
  label,
  hint,
  icon,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon}
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--text-primary)]">{label}</div>
          <div className="text-xs text-[var(--text-muted)] truncate">{hint}</div>
        </div>
      </div>
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'bg-love-gradient border-transparent'
            : 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export default function ProfilePage({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const {
    currentUserRole,
    pairCode,
    connectionStatus,
    pendingRequest,
    profiles,
    settings,
    updateProfile,
    updateSettings,
    approveConnectionRequest,
    declineConnectionRequest,
    signInAsRole,
    signOutDemo,
    resetDemoData,
  } = useAppStore();

  const role = currentUserRole ?? 'me';
  const partnerRole = role === 'me' ? 'partner' : 'me';
  const me = profiles[role];
  const partner = profiles[partnerRole];

  const [name, setName] = useState(me.display_name);
  const [nickname, setNickname] = useState(me.nickname || '');
  const [bio, setBio] = useState(me.bio);
  const [statusText, setStatusText] = useState(me.status_text);
  const [birthday, setBirthday] = useState(me.birthday || '');
  const [savedToast, setSavedToast] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);
  const [connectionSheetOpen, setConnectionSheetOpen] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        updateProfile(role, { avatar_path: dataUrl });
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 1800);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleExportZip() {
    try {
      await exportCoupleDataToZip(useAppStore.getState());
      setBackupMsg('Encrypted archive downloaded');
      setTimeout(() => setBackupMsg(null), 2400);
    } catch {
      setBackupMsg('Could not create backup archive');
    }
  }

  function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        JSON.parse(text);
        localStorage.setItem('onlyus.v5', text);
        window.location.reload();
      } catch {
        setBackupMsg('Invalid backup JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    updateProfile(role, {
      display_name: name.trim() || me.display_name,
      nickname: nickname.trim(),
      bio: bio.trim(),
      status_text: statusText.trim(),
      birthday: birthday.trim(),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  }

  function switchRole() {
    const next = role === 'me' ? 'partner' : 'me';
    signInAsRole(next);
    const p = profiles[next];
    setName(p.display_name);
    setNickname(p.nickname || '');
    setBio(p.bio);
    setStatusText(p.status_text);
    setBirthday(p.birthday || '');
  }

  const activeFrameStyle: FrameStyleId = settings.frameStyle ?? 'luminous';

  return (
    <div className="h-full overflow-y-auto no-scrollbar pb-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] md:pb-10">
      <ScreenHeader
        title={<span className="font-serif-love text-2xl">Profile &amp; Studio</span>}
        right={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={switchRole}
            className="gap-1.5"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="max-w-[110px] truncate">{partner.display_name}</span>
          </Button>
        }
      />

      <div className="max-w-3xl mx-auto px-4 md:px-8 pt-4 space-y-6">
        {/* 1. Connected Characters Bridge + Mutual Approval Hub */}
        <CoupleBridgeCard
          me={me}
          partner={partner}
          connectionStatus={connectionStatus}
          pairCode={pairCode}
          pendingRequest={pendingRequest}
          onApproveRequest={() => approveConnectionRequest()}
          onDeclineRequest={declineConnectionRequest}
          onManageConnection={() => setConnectionSheetOpen(true)}
        />

        {/* 2. Pro Profile Hero Identity & Outer Frame Card */}
        <TiltCard>
          <form onSubmit={saveProfile} className="pro-frame-card rounded-[24px] p-5 sm:p-6 space-y-5 text-left">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="flex items-center gap-4">
                <AvatarBubble profile={me} size="lg" showOnline />
                <div className="min-w-0 sm:hidden">
                  <div className="font-serif-love text-2xl text-[var(--text-primary)] truncate">
                    {me.display_name}
                  </div>
                  <button
                    type="button"
                    onClick={() => updateProfile(role, { online: !me.online })}
                    className="min-h-[44px] flex items-center gap-2 text-xs text-[var(--text-secondary)]"
                  >
                    <span className={`h-2 w-2 rounded-full ${me.online ? 'bg-emerald-400' : 'bg-[var(--text-muted)]'}`} />
                    <span className="underline">{me.online ? 'Online' : 'Appear Away'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div className="hidden sm:flex items-center justify-between gap-2">
                  <div>
                    <div className="font-serif-love text-2xl text-[var(--text-primary)] truncate">
                      {me.display_name}
                    </div>
                    {nickname && (
                      <div className="text-xs text-[var(--accent-primary)] font-medium">
                        &ldquo;{nickname}&rdquo;
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => updateProfile(role, { online: !me.online })}
                    className="min-h-[44px] px-3 rounded-full surface-sunken border border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-secondary)]"
                  >
                    <span className={`h-2 w-2 rounded-full ${me.online ? 'bg-emerald-400' : 'bg-[var(--text-muted)]'}`} />
                    <span>{me.online ? 'Online' : 'Away'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setAvatarStudioOpen(true)}
                    className="gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Pro Character Studio
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload Photo
                  </Button>
                  {me.avatar_path && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => updateProfile(role, { avatar_path: null })}
                    >
                      Clear Photo
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Outer Portrait Frame Selector */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] flex items-center gap-1.5">
                <Frame className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Outer Portrait Frame
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {AURA_RINGS.map((ring) => {
                  const active = (me.aura_ring ?? 'heartbeat') === ring.id;
                  return (
                    <button
                      key={ring.id}
                      type="button"
                      onClick={() => updateProfile(role, { aura_ring: ring.id as AuraRingId })}
                      className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-all shrink-0 flex items-center gap-1.5 ${
                        active
                          ? 'bg-love-gradient text-white border-transparent shadow-glow-pink'
                          : 'surface-sunken border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      <span>{ring.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean Structured Identity Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Display Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your display name"
                  className="w-full min-h-[44px] rounded-[12px] surface-sunken border border-[var(--border-strong)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Pet Name / Nickname</span>
                <input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g. Love, Honey"
                  className="w-full min-h-[44px] rounded-[12px] surface-sunken border border-[var(--border-strong)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Mood / Status</span>
                <input
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="How you are feeling right now"
                  className="w-full min-h-[44px] rounded-[12px] surface-sunken border border-[var(--border-strong)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Birthday</span>
                <input
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="w-full min-h-[44px] rounded-[12px] surface-sunken border border-[var(--border-strong)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">About You / Bio</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={2}
                  placeholder="A note your partner sees on your profile card"
                  className="w-full rounded-[12px] surface-sunken border border-[var(--border-strong)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] resize-none"
                />
              </label>
            </div>

            <Button type="submit" variant="primary" size="md" className="w-full">
              {savedToast ? 'Profile Saved' : 'Save Profile Changes'}
            </Button>
          </form>
        </TiltCard>

        {/* 3. Pro Customization Studio (Themes + Card Outer Borders + Bubbles + Wallpaper) */}
        <div className="pro-frame-card rounded-[24px] p-5 sm:p-6 space-y-5 text-left">
          <div>
            <div className="text-xs font-semibold flex items-center justify-between mb-3">
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Sun className="h-4 w-4 text-amber-400" /> Theme Mode
              </span>
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                {settings.themeMode}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {(
                [
                  { id: 'dark', label: 'Midnight', Icon: Moon },
                  { id: 'cream', label: 'Cream', Icon: Sun },
                  { id: 'rose', label: 'Rose', Icon: Sparkles },
                  { id: 'ocean', label: 'Ocean', Icon: Waves },
                  { id: 'emerald', label: 'Emerald', Icon: Trees },
                  { id: 'auto', label: 'Auto', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = (settings.themeMode ?? 'dark') === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateSettings({ themeMode: id })}
                    className={`min-h-[56px] py-2.5 px-2 rounded-2xl text-xs font-semibold flex flex-col items-center justify-center gap-1.5 border transition-all ${
                      active
                        ? 'bg-love-gradient text-white border-transparent shadow-glow-pink'
                        : 'surface-sunken border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card & Surface Outer Border Presets */}
          <div>
            <div className="text-xs font-semibold flex items-center gap-2 text-[var(--text-primary)] mb-2.5">
              <Frame className="h-4 w-4 text-[var(--accent-primary)]" />
              Outer Card &amp; Border Style
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FRAME_STYLES.map((frame) => {
                const active = activeFrameStyle === frame.id;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => updateSettings({ frameStyle: frame.id })}
                    className={`min-h-[56px] p-3 rounded-[16px] text-left flex items-center justify-between gap-3 border transition-all ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)]'
                        : 'surface-sunken border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">{frame.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{frame.desc}</div>
                    </div>
                    {active && <Check className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold flex items-center gap-2 text-[var(--text-primary)] mb-2.5">
              <Palette className="h-4 w-4 text-[var(--accent-primary)]" /> Chat Bubble Accent
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CHAT_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateSettings({ chatTheme: t.id })}
                  className={`min-h-[44px] px-3 py-2 rounded-[14px] text-left text-xs flex items-center gap-2 border transition-colors ${
                    settings.chatTheme === t.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                      : 'border-[var(--border-subtle)] surface-sunken text-[var(--text-secondary)]'
                  }`}
                >
                  <span className={`h-4 w-4 rounded-full bg-gradient-to-br shrink-0 ${t.colors}`} />
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)] mb-2">Background Canvas</div>
            <div className="flex gap-2 flex-wrap">
              {WALLPAPERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => updateSettings({ wallpaper: w.id })}
                  className={`min-h-[44px] px-4 rounded-full text-xs font-semibold border transition-colors ${
                    settings.wallpaper === w.id
                      ? 'bg-love-gradient text-white border-transparent shadow-glow-pink'
                      : 'surface-sunken border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Pro Preferences & Security Controls */}
        <div className="pro-frame-card rounded-[24px] overflow-hidden text-left">
          <ProSwitch
            checked={settings.soundEffects}
            onChange={(soundEffects) => updateSettings({ soundEffects })}
            label="Sound Effects"
            hint="Soft chimes on love notes, reveals & approvals"
            icon={<Volume2 className="h-5 w-5 text-[var(--accent-primary)] shrink-0" />}
          />
          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <ProSwitch
            checked={settings.readReceipts}
            onChange={(readReceipts) => updateSettings({ readReceipts })}
            label="Read Receipts"
            hint="Let your partner see when notes are opened"
            icon={<Shield className="h-5 w-5 text-[var(--accent-secondary)] shrink-0" />}
          />
          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={onOpenNotifications}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Bell className="h-5 w-5 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Notification Preferences</div>
                <div className="text-xs text-[var(--text-muted)] truncate">Quiet hours, sounds &amp; alerts</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </button>
          <div className="ml-12 border-t border-[var(--border-subtle)]" />
          <Link
            to="/settings/security"
            className="min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Lock className="h-5 w-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">App Lock, PIN &amp; Account Deletion</div>
                <div className="text-xs text-[var(--text-muted)] truncate">6-digit PBKDF2 lock, biometrics &amp; privacy</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--text-muted)] shrink-0" />
          </Link>
        </div>

        {/* 5. Archive Backup & Session Controls */}
        <div className="pro-frame-card rounded-[24px] p-5 space-y-3.5 text-xs text-left">
          <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text-primary)]">
            <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" /> Backup &amp; Device Session
          </div>
          <p className="text-[var(--text-muted)] leading-relaxed">
            Export an encrypted-ready ZIP archive of messages and memories, or restore a saved snapshot.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button type="button" variant="secondary" size="sm" onClick={handleExportZip} className="gap-1.5">
              <Download className="h-3.5 w-3.5" /> Export ZIP
            </Button>
            <input ref={importRef} type="file" accept="application/json" onChange={importBackup} className="hidden" />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => importRef.current?.click()}
              className="gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </Button>
          </div>
          {backupMsg && <p className="text-xs text-[var(--accent-primary)] text-center">{backupMsg}</p>}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={resetDemoData} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" /> Reset Local
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                signOutDemo();
                void useAuth.getState().signOut();
              }}
              className="gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </div>

      <AvatarStudioModal open={avatarStudioOpen} onClose={() => setAvatarStudioOpen(false)} />

      <Sheet
        open={connectionSheetOpen}
        onClose={() => setConnectionSheetOpen(false)}
        title="Connect & Approve Partner"
      >
        <CoupleConnectionHub onConnected={() => setConnectionSheetOpen(false)} />
      </Sheet>
    </div>
  );
}
