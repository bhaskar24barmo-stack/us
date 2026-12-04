import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Camera, Eye, EyeOff, Heart, MessageSquareHeart, Sparkles, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import AvatarBubble from '@/components/AvatarBubble';
import AvatarStudioModal from '@/components/AvatarStudioModal';
import CoupleConnectionHub from '@/components/CoupleConnectionHub';
import FloatingHearts from '@/components/FloatingHearts';
import GoogleMark from '@/components/GoogleMark';
import { Button } from '@/design-system/Button';
import { Input } from '@/design-system/Input';
import { Tabs } from '@/design-system/Tabs';
import { ACCENT_PALETTE, DEFAULT_ACCENT_COLOR } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/authStore';
import { buildAvatarSvgDataUrl, DEFAULT_AVATAR_CONFIG } from '@/lib/avatarSvg';
import { useAppStore } from '@/stores/useAppStore';
import type { AuraRingId } from '@/types/models';

type Stage = 'splash' | 'welcome' | 'login' | 'setup' | 'pair' | 'permissions';

const ACCENT_COLORS = ACCENT_PALETTE;

export default function SplashAndOnboarding() {
  const {
    currentUserRole,
    onboarded,
    profiles,
    signInAsRole,
    updateProfile,
    completeOnboarding,
  } = useAppStore();

  const { signIn, signUp, signInWithGoogle, signInWithOtp, verifyOtp } = useAuth();

  const [stage, setStage] = useState<Stage>(() => {
    if (currentUserRole && !onboarded) return 'setup';
    return 'splash';
  });

  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'otp'>('signin');
  const [nameInput, setNameInput] = useState(
    profiles.me.display_name === 'Bhaskar' || profiles.me.display_name === 'You' ? '' : profiles.me.display_name
  );
  const [partnerNameInput, setPartnerNameInput] = useState(
    profiles.partner.display_name === 'Purvika' || profiles.partner.display_name === 'Partner'
      ? ''
      : profiles.partner.display_name
  );
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  const [bioInput, setBioInput] = useState(profiles.me.bio);
  const [avatarPathInput, setAvatarPathInput] = useState<string>(
    () => profiles.me.avatar_path || buildAvatarSvgDataUrl(DEFAULT_AVATAR_CONFIG)
  );
  const [auraRingInput, setAuraRingInput] = useState<AuraRingId>(profiles.me.aura_ring ?? 'heartbeat');
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);
  const [accentInput, setAccentInput] = useState(profiles.me.accent_color || DEFAULT_ACCENT_COLOR);
  const [anniversaryInput, setAnniversaryInput] = useState(
    useAppStore.getState().world.anniversaryDate || new Date().toISOString().slice(0, 10)
  );
  const [timezoneInput] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [permNotif, setPermNotif] = useState<'idle' | 'granted' | 'denied'>('idle');

  useEffect(() => {
    if (stage !== 'splash') return;
    const t = setTimeout(() => setStage('welcome'), 1600);
    return () => clearTimeout(t);
  }, [stage]);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);

    if (authTab === 'signup') {
      const res = await signUp(emailInput, passwordInput, nameInput.trim() || undefined);
      setAuthBusy(false);
      if (!res.ok) {
        setAuthError(res.error ?? 'Could not create account.');
      } else {
        signInAsRole('me');
        if (nameInput.trim()) {
          updateProfile('me', { display_name: nameInput.trim() });
        }
        setStage('setup');
      }
    } else {
      const err = await signIn(emailInput, passwordInput);
      setAuthBusy(false);
      if (err) {
        setAuthError(err);
      } else {
        signInAsRole('me');
        setStage('setup');
      }
    }
  }

  async function handleSendOtp() {
    setAuthBusy(true);
    setAuthError(null);
    setAuthSuccess(null);

    const res = await signInWithOtp(emailInput);
    setAuthBusy(false);

    if (!res.ok) {
      setAuthError(res.error ?? 'Could not send verification code.');
    } else {
      setOtpSent(true);
      setAuthSuccess(`6-digit login code sent to ${emailInput}! Check your inbox.`);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);

    const res = await verifyOtp(emailInput, otpToken);
    setAuthBusy(false);

    if (!res.ok) {
      setAuthError(res.error ?? 'Invalid or expired code.');
    } else {
      signInAsRole('me');
      setStage('setup');
    }
  }

  function handleDemoEnter() {
    signInAsRole('me');
    setStage('setup');
  }

  function handleFinishSetup(e: React.FormEvent) {
    e.preventDefault();
    updateProfile('me', {
      display_name: nameInput.trim() || 'You',
      bio: bioInput.trim() || 'Sharing moments together',
      avatar_path: avatarPathInput,
      accent_color: accentInput,
      aura_ring: auraRingInput,
    });
    if (partnerNameInput.trim()) {
      updateProfile('partner', { display_name: partnerNameInput.trim() });
    }
    if (anniversaryInput) {
      useAppStore.getState().updateWorld({ anniversaryDate: anniversaryInput });
    }
    setStage('pair');
  }

  return (
    <div className="relative min-h-full w-full overflow-hidden bg-editorial-canvas flex items-center justify-center p-4">
      <FloatingHearts density="subtle" />

      <AnimatePresence mode="wait">
        {stage === 'splash' && (
          <motion.div
            key="splash"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex flex-col items-center text-center"
          >
            <div className="h-20 w-20 rounded-[20px] bg-[var(--accent-primary)] flex items-center justify-center shadow-[var(--card-shadow)] mb-5">
              <Heart className="h-10 w-10 text-white fill-white" />
            </div>
            <h1 className="font-serif-love text-4xl tracking-tight text-[var(--text-primary)]">
              ONLYUS
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">Private space for two</p>
            <div className="mt-7 w-40 h-1 rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full bg-[var(--accent-primary)] rounded-full"
              />
            </div>
          </motion.div>
        )}

        {stage === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[20px] p-7 sm:p-8 text-center shadow-[var(--card-shadow)]"
          >
            <div className="mx-auto mb-5 h-14 w-14 rounded-[16px] bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 flex items-center justify-center">
              <Sparkles className="h-7 w-7 text-[var(--accent-primary)]" />
            </div>
            <h2 className="font-serif-love text-3xl text-[var(--text-primary)]">
              Welcome to ONLYUS
            </h2>
            <p className="mt-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
              Your private sanctuary for instant snaps, voice notes, HD video calls, and real-time presence.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-2.5 text-xs text-[var(--text-primary)] font-medium">
              <div className="surface-sunken rounded-[12px] px-2.5 py-3 flex flex-col items-center gap-2">
                <MessageSquareHeart className="h-5 w-5 text-[var(--accent-primary)]" />
                <span>Private Chat</span>
              </div>
              <div className="surface-sunken rounded-[12px] px-2.5 py-3 flex flex-col items-center gap-2">
                <Camera className="h-5 w-5 text-[var(--accent-secondary)]" />
                <span>Live Snaps</span>
              </div>
              <div className="surface-sunken rounded-[12px] px-2.5 py-3 flex flex-col items-center gap-2">
                <Video className="h-5 w-5 text-[var(--semantic-success)]" />
                <span>HD Calls</span>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => setStage('login')}
              className="mt-7 w-full"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        )}

        {stage === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[20px] p-6 sm:p-7 shadow-[var(--card-shadow)] space-y-4"
          >
            <div>
              <h2 className="font-serif-love text-2xl tracking-tight text-[var(--text-primary)]">
                {authTab === 'signup' ? 'Create Account' : 'Welcome Back'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {authTab === 'signup'
                  ? 'Start your private couple space'
                  : 'Sign in to connect with your partner'}
              </p>
            </div>

            <Tabs
              value={authTab}
              onChange={(next) => {
                setAuthTab(next);
                setAuthError(null);
                setAuthSuccess(null);
              }}
              options={[
                { id: 'signin', label: 'Sign In' },
                { id: 'signup', label: 'Register' },
                { id: 'otp', label: 'Magic Code' },
              ]}
            />

            {authError && (
              <div role="alert" className="p-3 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--semantic-danger)]/35 text-[var(--text-danger)] text-xs">
                {authError}
              </div>
            )}

            {authSuccess && (
              <div role="status" className="p-3 rounded-[12px] bg-emerald-500/12 border border-emerald-500/30 text-[var(--semantic-success)] text-xs">
                {authSuccess}
              </div>
            )}

            {(authTab === 'signin' || authTab === 'signup') && (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                {authTab === 'signup' && (
                  <Input
                    label="Your Name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Alex"
                    required
                  />
                )}

                <Input
                  label="Email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  required
                />

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] pl-0.5 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      className="w-full min-h-[44px] px-3.5 py-2.5 pr-11 rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" variant="primary" size="lg" disabled={authBusy} className="w-full mt-2">
                  {authBusy
                    ? 'Connecting…'
                    : authTab === 'signup'
                    ? 'Create Couple Account'
                    : 'Sign In to ONLYUS'}
                </Button>
              </form>
            )}

            {authTab === 'otp' && (
              <div className="space-y-3">
                <Input
                  label="Email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  required
                />

                {!otpSent ? (
                  <Button type="button" variant="primary" size="lg" onClick={handleSendOtp} disabled={authBusy} className="w-full">
                    {authBusy ? 'Sending Code…' : 'Send 6-Digit Login Code'}
                  </Button>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <Input
                      label="Enter 6-Digit Code"
                      type="text"
                      pattern="[0-9A-Za-z]{6}"
                      maxLength={8}
                      value={otpToken}
                      onChange={(e) => setOtpToken(e.target.value)}
                      placeholder="123456"
                      required
                      autoFocus
                      className="text-center text-lg tracking-widest font-mono"
                    />
                    <Button type="submit" variant="primary" size="lg" disabled={authBusy} className="w-full">
                      {authBusy ? 'Verifying…' : 'Verify Code & Enter'}
                    </Button>
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                      >
                        Resend Code
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="relative flex items-center pt-1 pb-0.5">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 flex-shrink text-[10px] text-[var(--text-muted)] uppercase tracking-wider">or</span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            <button
              type="button"
              onClick={async () => {
                setAuthError(null);
                setAuthBusy(true);
                const res = await signInWithGoogle();
                setAuthBusy(false);
                if (!res.ok) setAuthError(res.error ?? 'Google sign-in failed.');
              }}
              disabled={authBusy}
              className="w-full min-h-[46px] flex items-center justify-center gap-3 py-2.5 rounded-[12px] surface-card border border-[var(--border-strong)] hover:border-[var(--text-muted)] text-[var(--text-primary)] font-semibold text-sm transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <GoogleMark size={18} />
              {authBusy ? 'Connecting…' : 'Continue with Google'}
            </button>

            <div className="pt-2 text-center border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={handleDemoEnter}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mx-auto py-1.5 min-h-[38px]"
              >
                Continue without account (Local Preview)
              </button>
            </div>
          </motion.div>
        )}

        {stage === 'setup' && (
          <motion.form
            key="setup"
            onSubmit={handleFinishSetup}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[20px] p-6 sm:p-7 shadow-[var(--card-shadow)] space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar"
          >
            {/* Setup Progress */}
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
              <span className="text-[var(--accent-primary)]">Step 1 of 3 · Profile</span>
              <div className="flex gap-1.5">
                <span className="h-1.5 w-6 rounded-full bg-[var(--accent-primary)]" />
                <span className="h-1.5 w-4 rounded-full bg-[var(--border-strong)]" />
                <span className="h-1.5 w-4 rounded-full bg-[var(--border-strong)]" />
              </div>
            </div>

            <div>
              <h2 className="font-serif-love text-3xl text-[var(--text-primary)] tracking-tight">
                Craft Your Character
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Customize how your portrait and outer frame appear to your partner.
              </p>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-[20px] surface-sunken border border-[var(--border-subtle)]">
              <AvatarBubble
                profile={{
                  ...profiles.me,
                  display_name: nameInput || 'You',
                  avatar_path: avatarPathInput,
                  aura_ring: auraRingInput,
                }}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Pro Portrait Studio</div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Face, hair, outfit &amp; outer ring</p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setAvatarStudioOpen(true)}
                className="shrink-0"
              >
                Customize
              </Button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Your Name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Alex"
                  maxLength={24}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[12px] surface-sunken border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Partner’s Name (Optional)</label>
                <input
                  type="text"
                  value={partnerNameInput}
                  onChange={(e) => setPartnerNameInput(e.target.value)}
                  placeholder="e.g. Jordan"
                  maxLength={24}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[12px] surface-sunken border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Mood / Bio</label>
                <input
                  type="text"
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  maxLength={60}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[12px] surface-sunken border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Anniversary Date</label>
                <input
                  type="date"
                  value={anniversaryInput}
                  onChange={(e) => setAnniversaryInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[12px] surface-sunken border border-[var(--border-strong)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Couple Accent</label>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setAccentInput(c)}
                      className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-full border-2 transition-transform ${
                        accentInput === c ? 'border-[var(--text-primary)] scale-105' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Accent ${c}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[var(--text-muted)]">
              Timezone: <span className="text-[var(--text-secondary)]">{timezoneInput}</span>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full gap-2">
              <span>Continue to QR &amp; Pairing</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.form>
        )}

        {stage === 'pair' && (
          <motion.div
            key="pair"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[20px] p-5 sm:p-6 shadow-[var(--card-shadow)] space-y-5 max-h-[92dvh] overflow-y-auto no-scrollbar"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
              <span className="text-[var(--accent-primary)]">Step 2 of 3 · QR &amp; Approval</span>
              <div className="flex gap-1.5">
                <span className="h-1.5 w-4 rounded-full bg-[var(--accent-primary)]" />
                <span className="h-1.5 w-6 rounded-full bg-[var(--accent-primary)]" />
                <span className="h-1.5 w-4 rounded-full bg-[var(--border-strong)]" />
              </div>
            </div>

            <div>
              <h2 className="font-serif-love text-3xl text-[var(--text-primary)] tracking-tight">
                Link Your Characters
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Share your QR invite or scan your partner’s code. Both partners approve before connecting.
              </p>
            </div>

            <CoupleConnectionHub onConnected={() => setStage('permissions')} />

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setStage('setup')}>
                Back
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setStage('permissions')}>
                Continue Setup <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </motion.div>
        )}

        {stage === 'permissions' && (
          <motion.div
            key="permissions"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[20px] p-6 sm:p-7 shadow-[var(--card-shadow)] space-y-4"
          >
            <div>
              <h2 className="font-serif-love text-2xl text-[var(--text-primary)]">Permissions</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                ONLYUS asks for permissions only when you need them. You can enable notifications now or later.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="surface-sunken rounded-[12px] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">Notifications</div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    Get notified for messages, love notes &amp; incoming calls
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={permNotif === 'granted' ? 'secondary' : 'primary'}
                  onClick={async () => {
                    if (typeof Notification !== 'undefined') {
                      const res = await Notification.requestPermission();
                      setPermNotif(res === 'granted' ? 'granted' : 'denied');
                    }
                  }}
                  className="shrink-0"
                >
                  {permNotif === 'granted' ? 'Enabled ✓' : permNotif === 'denied' ? 'Denied' : 'Enable'}
                </Button>
              </div>
              <div className="surface-sunken rounded-[12px] p-3.5">
                <div className="font-semibold text-[var(--text-primary)]">Camera &amp; Microphone</div>
                <div className="text-[var(--text-muted)] mt-0.5">
                  Requested automatically when you open Camera, Voice Notes, or Calls.
                </div>
              </div>
            </div>

            <Button type="button" variant="primary" size="lg" onClick={completeOnboarding} className="w-full">
              Enter ONLYUS
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <AvatarStudioModal
        open={avatarStudioOpen}
        onClose={() => setAvatarStudioOpen(false)}
        onApply={(dataUrl, accentColor, auraRing) => {
          setAvatarPathInput(dataUrl);
          setAccentInput(accentColor);
          if (auraRing) setAuraRingInput(auraRing);
        }}
      />
    </div>
  );
}
