import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import GoogleMark from '@/components/GoogleMark';
import { Tabs } from '@/design-system/Tabs';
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
        <Tabs
          value={authTab}
          onChange={(next) => {
            setAuthTab(next);
            setError(null);
            setSuccess(null);
          }}
          options={[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Register' },
            { id: 'otp', label: 'Magic Code' },
          ]}
        />

        {error && (
          <p role="alert" className="p-3 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--semantic-danger)]/35 text-xs text-[var(--text-danger)]">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="p-3 rounded-[12px] bg-emerald-500/12 border border-emerald-500/30 text-xs text-[var(--semantic-success)]">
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
                className={`${inputCls} pr-11`}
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
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {authTab === 'signin' && (
              <div className="flex items-center justify-end text-xs">
                <Link to="/forgot" className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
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
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                  >
                    Resend Code
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Google One-Tap Sign In */}
        <div className="relative flex items-center pt-1 pb-0.5">
          <div className="flex-grow border-t border-[var(--border-subtle)]" />
          <span className="mx-3 flex-shrink text-[11px] text-[var(--text-muted)] uppercase tracking-wider">or</span>
          <div className="flex-grow border-t border-[var(--border-subtle)]" />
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
          className="w-full min-h-[46px] flex items-center justify-center gap-3 py-2.5 rounded-[12px] bg-[var(--surface-card)] border border-[var(--border-strong)] hover:border-[var(--text-muted)] text-[var(--text-primary)] font-semibold text-sm transition-all active:scale-[0.98] disabled:opacity-50"
        >
          <GoogleMark size={18} />
          {busy ? 'Connecting…' : 'Continue with Google'}
        </button>

        {/* Quick Preview Option */}
        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={handleDemoLogin}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mx-auto py-2 min-h-[40px]"
          >
            Continue without account (Local Preview)
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
