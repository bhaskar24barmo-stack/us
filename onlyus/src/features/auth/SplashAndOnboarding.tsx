import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Camera, Check, Copy, Eye, EyeOff, Heart, KeyRound, Mail, MessageSquareHeart, Share2, Sparkles, UserPlus, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import AvatarStudioModal from '@/components/AvatarStudioModal';
import FloatingHearts from '@/components/FloatingHearts';
import { useAuth } from '@/features/auth/authStore';
import { buildAvatarSvgDataUrl, DEFAULT_AVATAR_CONFIG } from '@/lib/avatarSvg';
import { useAppStore } from '@/stores/useAppStore';

type Stage = 'splash' | 'welcome' | 'login' | 'setup' | 'pair' | 'permissions';

const ACCENT_COLORS = ['#ff4d8d', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e'];

export default function SplashAndOnboarding() {
  const {
    currentUserRole,
    onboarded,
    pairCode,
    profiles,
    signInAsRole,
    setPairCode,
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
  const [avatarStudioOpen, setAvatarStudioOpen] = useState(false);
  const [accentInput, setAccentInput] = useState(profiles.me.accent_color || '#e11d48');
  const [anniversaryInput, setAnniversaryInput] = useState(
    useAppStore.getState().world.anniversaryDate || new Date().toISOString().slice(0, 10)
  );
  const [timezoneInput] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [permNotif, setPermNotif] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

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
    });
    if (partnerNameInput.trim()) {
      updateProfile('partner', { display_name: partnerNameInput.trim() });
    }
    if (anniversaryInput) {
      useAppStore.getState().updateWorld({ anniversaryDate: anniversaryInput });
    }
    setStage('pair');
  }

  async function handleCopyPairCode() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(pairCode);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      }
    } catch {
      // ignore
    }
  }

  async function handleSharePairCode() {
    const text = `Join my private couple space on ONLYUS! 💕 Enter my Pair Code: ${pairCode}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Join me on ONLYUS',
          text,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopyPairCode();
  }

  function handleConnectPartnerCode(e: React.FormEvent) {
    e.preventDefault();
    if (partnerCodeInput.trim()) {
      setPairCode(partnerCodeInput.trim());
    }
    setStage('permissions');
  }

  return (
    <div className="relative min-h-full w-full overflow-hidden bg-ink-950 bg-midnight-radial flex items-center justify-center p-4">
      <FloatingHearts />

      <AnimatePresence mode="wait">
        {stage === 'splash' && (
          <motion.div
            key="splash"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.06 }}
            transition={{ duration: 0.45 }}
            className="relative z-10 flex flex-col items-center text-center"
          >
            <motion.div
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="h-24 w-24 rounded-[28px] bg-love-gradient flex items-center justify-center shadow-glow-pink mb-6"
            >
              <Heart className="h-12 w-12 text-white fill-white" />
            </motion.div>
            <h1 className="text-4xl font-bold tracking-tight bg-love-gradient bg-clip-text text-transparent">
              ONLYUS
            </h1>
            <p className="mt-2 text-sm text-white/65 tracking-wide">Private space for two</p>
            <div className="mt-8 w-44 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 1.9, ease: 'easeInOut' }}
                className="h-full w-full bg-love-gradient rounded-full"
              />
            </div>
          </motion.div>
        )}

        {stage === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-md glass rounded-[32px] p-8 text-center shadow-glass"
          >
            <div className="mx-auto mb-5 h-16 w-16 rounded-2xl bg-love-gradient-soft border border-rose-glow/30 flex items-center justify-center shadow-glow-pink">
              <Sparkles className="h-8 w-8 text-rose-glow" />
            </div>
            <h2 className="text-3xl font-bold bg-love-gradient bg-clip-text text-transparent">
              Welcome to ONLYUS
            </h2>
            <p className="mt-3 text-sm text-white/70 leading-relaxed">
              Your private sanctuary for instant snaps, voice notes, HD video calls, and real-time presence.
            </p>
            <div className="mt-7 grid grid-cols-3 gap-2.5 text-xs text-white/85 font-medium">
              <div className="glass rounded-2xl px-2.5 py-3 flex flex-col items-center gap-2 border border-white/10">
                <MessageSquareHeart className="h-5 w-5 text-rose-400" />
                <span>Private Chat</span>
              </div>
              <div className="glass rounded-2xl px-2.5 py-3 flex flex-col items-center gap-2 border border-white/10">
                <Camera className="h-5 w-5 text-violet-400" />
                <span>Live Snaps</span>
              </div>
              <div className="glass rounded-2xl px-2.5 py-3 flex flex-col items-center gap-2 border border-white/10">
                <Video className="h-5 w-5 text-sky-400" />
                <span>HD Calls</span>
              </div>
            </div>
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={() => setStage('login')}
              className="mt-7 w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink flex items-center justify-center gap-2"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </motion.button>
          </motion.div>
        )}

        {stage === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-md glass rounded-[32px] p-6 shadow-glass space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  {authTab === 'signup' ? 'Create Account' : 'Welcome Back'}
                </h2>
                <p className="text-xs text-white/60 mt-0.5">
                  {authTab === 'signup'
                    ? 'Start your private couple space'
                    : 'Sign in to connect with your partner'}
                </p>
              </div>
            </div>

            {/* Auth Mode Tabs */}
            <div className="grid grid-cols-3 p-1 rounded-2xl bg-white/5 border border-white/10 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-colors ${
                  authTab === 'signin'
                    ? 'bg-love-gradient text-white font-semibold shadow-glow-pink'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <KeyRound className="h-3 w-3" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-colors ${
                  authTab === 'signup'
                    ? 'bg-love-gradient text-white font-semibold shadow-glow-pink'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <UserPlus className="h-3 w-3" /> Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('otp');
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-colors ${
                  authTab === 'otp'
                    ? 'bg-love-gradient text-white font-semibold shadow-glow-pink'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Mail className="h-3 w-3" /> Code
              </button>
            </div>

            {authError && (
              <div role="alert" className="p-3 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs">
                {authError}
              </div>
            )}

            {authSuccess && (
              <div role="status" className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs">
                {authSuccess}
              </div>
            )}

            {/* Password Auth Form (Sign In / Register) */}
            {(authTab === 'signin' || authTab === 'signup') && (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                {authTab === 'signup' && (
                  <div>
                    <label className="block text-[11px] text-white/60 mb-1">Your Name</label>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="e.g. Alex"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder-white/30 focus:outline-none focus:border-rose-glow"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-white/60 mb-1">Email</label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder-white/30 focus:outline-none focus:border-rose-glow"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-white/60 mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder-white/30 focus:outline-none focus:border-rose-glow"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink flex items-center justify-center gap-2 mt-4 disabled:opacity-50"
                >
                  {authBusy
                    ? 'Connecting…'
                    : authTab === 'signup'
                    ? 'Create Couple Account'
                    : 'Sign In to ONLYUS'}
                </motion.button>
              </form>
            )}

            {/* Email OTP Auth Form */}
            {authTab === 'otp' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-white/60 mb-1">Email</label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder-white/30 focus:outline-none focus:border-rose-glow"
                  />
                </div>

                {!otpSent ? (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={handleSendOtp}
                    disabled={authBusy}
                    className="w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
                  >
                    {authBusy ? 'Sending Code…' : 'Send 6-Digit Login Code'}
                  </motion.button>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-white/60 mb-1">Enter 6-Digit Code</label>
                      <input
                        type="text"
                        pattern="[0-9A-Za-z]{6}"
                        maxLength={8}
                        value={otpToken}
                        onChange={(e) => setOtpToken(e.target.value)}
                        placeholder="123456"
                        required
                        autoFocus
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-rose-glow text-center text-lg tracking-widest font-mono text-white focus:outline-none"
                      />
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="submit"
                      disabled={authBusy}
                      className="w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {authBusy ? 'Verifying…' : 'Verify Code & Enter'}
                    </motion.button>
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        className="text-[11px] text-white/60 hover:text-white underline"
                      >
                        Resend Code
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* ── Google One-Tap Sign In ── */}
            <div className="relative flex items-center pt-1 pb-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="mx-3 flex-shrink text-[10px] text-white/40 uppercase tracking-widest">or</span>
              <div className="flex-grow border-t border-white/10" />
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
              className="w-full flex items-center justify-center gap-3 py-3 rounded-2xl bg-white hover:bg-white/95 text-gray-800 font-medium text-xs transition-all shadow-md active:scale-[0.98] disabled:opacity-50"
              style={{ minHeight: '44px' }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              {authBusy ? 'Connecting…' : 'Continue with Google'}
            </button>

            {/* Quick Guest Preview */}
            <div className="pt-2 text-center border-t border-white/10">
              <button
                type="button"
                onClick={handleDemoEnter}
                className="text-xs text-white/50 hover:text-white/85 transition-colors mx-auto py-1"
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
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-md glass rounded-[32px] p-7 shadow-glass space-y-4"
          >
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Customize Your Profile</h2>
              <p className="text-xs text-white/60 mt-1">Design how your partner sees you in ONLYUS.</p>
            </div>

            <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
              <img
                src={avatarPathInput}
                alt="Your character"
                className="h-16 w-16 rounded-full object-cover border border-white/25 shadow-lg shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-white">Your Snap Character</div>
                <p className="text-[11px] text-white/55 mt-0.5">Customize face, hair, outfit &amp; aura</p>
              </div>
              <button
                type="button"
                onClick={() => setAvatarStudioOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-love-gradient text-white text-xs font-semibold shadow-glow-pink shrink-0 min-h-[38px]"
              >
                Customize
              </button>
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Your Name</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Alex"
                maxLength={24}
                required
                className="w-full px-4 py-3 rounded-2xl glass text-white focus:outline-none focus:border-rose-glow text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Partner's Nickname (Optional)</label>
              <input
                type="text"
                value={partnerNameInput}
                onChange={(e) => setPartnerNameInput(e.target.value)}
                placeholder="e.g. Jordan / My Love"
                maxLength={24}
                className="w-full px-4 py-3 rounded-2xl glass text-white focus:outline-none focus:border-rose-glow text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Status / Bio</label>
              <input
                type="text"
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                maxLength={60}
                className="w-full px-4 py-3 rounded-2xl glass text-white focus:outline-none focus:border-rose-glow text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/60 mb-1.5">Anniversary</label>
                <input
                  type="date"
                  value={anniversaryInput}
                  onChange={(e) => setAnniversaryInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-2xl glass text-white text-xs focus:outline-none focus:border-rose-glow"
                />
              </div>

              <div>
                <label className="block text-xs text-white/60 mb-1.5">Accent Color</label>
                <div className="flex gap-1.5 pt-1.5">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setAccentInput(c)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        accentInput === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Accent ${c}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-white/50">
              Timezone detected: <span className="text-white/80">{timezoneInput}</span>
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink flex items-center justify-center gap-2"
            >
              Continue to Couple Pairing <ArrowRight className="h-4 w-4" />
            </motion.button>
          </motion.form>
        )}

        {stage === 'pair' && (
          <motion.div
            key="pair"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-md glass rounded-[32px] p-7 shadow-glass space-y-5"
          >
            <div>
              <h2 className="text-2xl font-bold bg-love-gradient bg-clip-text text-transparent">
                Connect with Your Partner
              </h2>
              <p className="text-xs text-white/60 mt-1">
                ONLYUS creates a private encrypted sanctuary strictly between two people.
              </p>
            </div>

            {/* My Invite Code Card */}
            <div className="glass rounded-2xl p-4 border border-rose-glow/30 space-y-3 bg-white/5">
              <div className="text-[11px] text-white/60 uppercase font-semibold tracking-wider">
                Your Couple Pair Code
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xl font-bold text-white tracking-wider">
                  {pairCode}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPairCode}
                    className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5 text-xs"
                  >
                    {copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSharePairCode}
                    className="p-2.5 rounded-xl bg-love-gradient text-white flex items-center gap-1.5 text-xs font-medium shadow-glow-pink"
                  >
                    <Share2 className="h-4 w-4" /> Share
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-white/50">
                Share this 6-digit code with your partner. Once they enter it, your private space is synced.
              </p>
            </div>

            {/* Enter Partner's Code Form */}
            <form onSubmit={handleConnectPartnerCode} className="space-y-3">
              <label className="block text-xs text-white/70">Already have your partner's code?</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. ONLYUS-849210"
                  value={partnerCodeInput}
                  onChange={(e) => setPartnerCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm font-mono tracking-wider text-white uppercase focus:outline-none focus:border-rose-glow"
                />
                <button
                  type="submit"
                  disabled={!partnerCodeInput.trim()}
                  className="px-5 py-2.5 rounded-xl bg-love-gradient text-white font-semibold text-xs shadow-glow-pink disabled:opacity-40"
                >
                  Pair
                </button>
              </div>
            </form>

            <button
              type="button"
              onClick={() => setStage('permissions')}
              className="w-full text-center text-xs text-white/50 hover:text-white pt-2 block"
            >
              I will connect later → Continue
            </button>
          </motion.div>
        )}

        {stage === 'permissions' && (
          <motion.div
            key="permissions"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-md glass rounded-[32px] p-7 shadow-glass space-y-4"
          >
            <div>
              <h2 className="text-2xl font-bold">Permissions</h2>
              <p className="text-xs text-white/60 mt-1">
                ONLYUS asks for permissions only when you need them. You can enable notifications now or later.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="glass rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">Notifications</div>
                  <div className="text-white/55">Get notified for messages, love notes &amp; incoming calls</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (typeof Notification !== 'undefined') {
                      const res = await Notification.requestPermission();
                      setPermNotif(res === 'granted' ? 'granted' : 'denied');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-love-gradient text-white font-semibold shrink-0"
                >
                  {permNotif === 'granted' ? 'Enabled ✓' : permNotif === 'denied' ? 'Denied' : 'Enable'}
                </button>
              </div>
              <div className="glass rounded-2xl p-3.5">
                <div className="font-semibold">Camera &amp; Microphone</div>
                <div className="text-white/55">Requested automatically when you open Camera, Voice Notes, or Calls.</div>
              </div>
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={completeOnboarding}
              className="w-full py-3.5 rounded-2xl bg-love-gradient font-semibold text-white shadow-glow-pink min-h-[48px]"
            >
              Enter ONLYUS
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AvatarStudioModal
        open={avatarStudioOpen}
        onClose={() => setAvatarStudioOpen(false)}
        onApply={(dataUrl, accentColor) => {
          setAvatarPathInput(dataUrl);
          setAccentInput(accentColor);
        }}
      />
    </div>
  );
}
