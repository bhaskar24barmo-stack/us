import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from './authStore';
import { AuthShell, btnCls, inputCls } from './AuthShell';
import { useAppStore } from '@/stores/useAppStore';

export default function LoginPage() {
  const { session, signIn, signUp, signInWithGoogle, signInWithOtp, verifyOtp } = useAuth();
  const { signInAsRole, completeOnboarding } = useAppStore();
  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'otp'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpToken, setOtpToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/" replace />;

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);

    if (authTab === 'signup') {
      const res = await signUp(email, password, name);
      setBusy(false);
      if (!res.ok) {
        setError(res.error ?? 'Could not create account.');
      } else {
        setSuccess('Account created! Welcome to ONLYUS.');
      }
    } else {
      const err = await signIn(email, password);
      setBusy(false);
      if (err) setError(err);
    }
  }

  async function handleSendOtp() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await signInWithOtp(email);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not send verification code.');
    } else {
      setOtpSent(true);
      setSuccess(`6-digit login code sent to ${email}! Check your inbox.`);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await verifyOtp(email, otpToken);
    setBusy(false);
    if (!res.ok) setError(res.error ?? 'Invalid or expired code.');
  }

  function handleDemoLogin() {
    signInAsRole('me');
    completeOnboarding();
  }

  return (
    <AuthShell title="ONLYUS" subtitle="Private space for two. Anywhere in the world.">
      <div className="space-y-4">
        {/* Tab Selector */}
        <div className="grid grid-cols-3 p-1 rounded-xl bg-white/5 border border-white/10 text-xs font-medium">
          <button
            type="button"
            onClick={() => { setAuthTab('signin'); setError(null); setSuccess(null); }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1 transition-colors ${
              authTab === 'signin' ? 'bg-love-gradient text-white font-semibold shadow-glow-pink' : 'text-white/60'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => { setAuthTab('signup'); setError(null); setSuccess(null); }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1 transition-colors ${
              authTab === 'signup' ? 'bg-love-gradient text-white font-semibold shadow-glow-pink' : 'text-white/60'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Register
          </button>
          <button
            type="button"
            onClick={() => { setAuthTab('otp'); setError(null); setSuccess(null); }}
            className={`py-2 rounded-lg flex items-center justify-center gap-1 transition-colors ${
              authTab === 'otp' ? 'bg-love-gradient text-white font-semibold shadow-glow-pink' : 'text-white/60'
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> Magic Code
          </button>
        </div>

        {error && (
          <p role="alert" className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-xs text-emerald-300">
            {success}
          </p>
        )}

        {/* Password / Register Mode */}
        {(authTab === 'signin' || authTab === 'signup') && (
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            {authTab === 'signup' && (
              <input
                className={inputCls}
                type="text"
                placeholder="Your Name / Nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}
            <input
              className={inputCls}
              type="email"
              autoComplete="username"
              placeholder="Your Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <div className="relative">
              <input
                className={`${inputCls} pr-10`}
                type={showPassword ? 'text' : 'password'}
                autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                placeholder="Password (min 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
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

            {authTab === 'signin' && (
              <div className="flex items-center justify-end text-[11px]">
                <Link to="/forgot" className="text-white/60 hover:text-white">
                  Forgot password?
                </Link>
              </div>
            )}

            <button className={btnCls} disabled={busy}>
              {busy
                ? 'Connecting…'
                : authTab === 'signup'
                ? 'Create Couple Account'
                : 'Sign In to ONLYUS'}
            </button>
          </form>
        )}

        {/* OTP Mode */}
        {authTab === 'otp' && (
          <div className="space-y-3">
            <input
              className={inputCls}
              type="email"
              placeholder="Your Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {!otpSent ? (
              <button type="button" onClick={handleSendOtp} className={btnCls} disabled={busy}>
                {busy ? 'Sending Code…' : 'Send 6-Digit Login Code'}
              </button>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <input
                  className={`${inputCls} text-center font-mono text-lg tracking-widest`}
                  type="text"
                  pattern="[0-9A-Za-z]{6}"
                  maxLength={8}
                  placeholder="123456"
                  value={otpToken}
                  onChange={(e) => setOtpToken(e.target.value)}
                  required
                  autoFocus
                />
                <button className={btnCls} disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify Code & Enter'}
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    className="text-xs text-white/60 hover:text-white underline"
                  >
                    Resend Code
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ── Google One-Tap Sign In ── */}
        <div className="relative flex items-center pt-2 pb-1">
          <div className="flex-grow border-t border-white/10" />
          <span className="mx-3 flex-shrink text-[11px] text-white/40 uppercase tracking-widest">or continue with</span>
          <div className="flex-grow border-t border-white/10" />
        </div>

        <button
          type="button"
          onClick={async () => {
            setError(null);
            setBusy(true);
            const res = await signInWithGoogle();
            setBusy(false);
            if (!res.ok) setError(res.error ?? 'Google sign-in failed.');
          }}
          disabled={busy}
          className="w-full flex items-center justify-center gap-3 py-3 rounded-xl bg-white hover:bg-white/90 text-gray-800 font-medium text-sm transition-all shadow-lg active:scale-[0.98]"
          style={{ minHeight: '48px' }}
        >
          {/* Google "G" SVG */}
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          {busy ? 'Connecting…' : 'Continue with Google'}
        </button>

        {/* Quick Demo Preview Option */}
        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={handleDemoLogin}
            className="text-xs text-rose-glow/80 hover:text-rose-glow flex items-center justify-center gap-1.5 mx-auto py-2"
          >
            <Sparkles className="h-3 w-3" /> Explore App in Demo Mode
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
