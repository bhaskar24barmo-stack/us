import { useEffect, useState } from 'react';
import { motion, useAnimation } from 'framer-motion';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useLock } from './lockStore';

export default function LockScreen() {
  const { unlockWithPin, unlockWithBiometric, biometric } = useLock();
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const shake = useAnimation();

  useEffect(() => {
    if (biometric) void unlockWithBiometric();
  }, [biometric, unlockWithBiometric]);

  async function press(d: string) {
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    if (next.length < 6) return;
    const r = await unlockWithPin(next);
    if (r !== 'ok') {
      setMsg(
        r === 'wait'
          ? 'Too many tries. Wait a moment.'
          : r === 'wiped'
          ? 'Too many tries. Please sign in again.'
          : 'Incorrect PIN. Please try again.'
      );
      await shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.35 } });
      setPin('');
    }
  }

  return (
    <div
      style={{ zIndex: 'var(--z-lock)' }}
      className="fixed inset-0 grid place-items-center bg-[var(--surface-canvas)]/96 backdrop-blur-2xl px-6"
    >
      <div className="w-full max-w-[300px] text-center space-y-6">
        <div className="space-y-2.5">
          <div className="mx-auto h-12 w-12 rounded-[14px] bg-[var(--accent-soft)] border border-[var(--accent-primary)]/30 flex items-center justify-center text-[var(--accent-primary)]">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="font-serif-love text-2xl text-[var(--text-primary)]">Private Lock</h2>
          <p className="text-xs text-[var(--text-muted)]" role={msg ? 'alert' : undefined}>
            {msg || 'Enter your 6-digit PIN'}
          </p>
        </div>

        <motion.div animate={shake} className="flex justify-center gap-3.5" aria-label={`Entered ${pin.length} of 6 digits`}>
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className={`h-3 w-3 rounded-full transition-colors ${
                i < pin.length
                  ? 'bg-[var(--accent-primary)]'
                  : 'bg-[var(--surface-elevated)] border border-[var(--border-strong)]'
              }`}
            />
          ))}
        </motion.div>

        <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void press(d)}
              className="surface-card h-16 rounded-[14px] text-xl font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-95 transition-all"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void unlockWithBiometric()}
            disabled={!biometric}
            aria-label="Biometric unlock"
            className="h-16 rounded-[14px] grid place-items-center text-[var(--accent-primary)] hover:bg-[var(--surface-sunken)] disabled:opacity-0 transition-colors"
          >
            <Fingerprint className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => void press('0')}
            className="surface-card h-16 rounded-[14px] text-xl font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-95 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Delete digit"
            className="h-16 rounded-[14px] grid place-items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-sunken)] transition-colors"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
