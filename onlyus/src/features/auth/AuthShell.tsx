import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import type { ReactNode } from 'react';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="min-h-full grid place-items-center px-5 py-8 bg-editorial-canvas overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[400px] rounded-[20px] bg-[var(--surface-elevated)] border border-[var(--border-strong)] p-6 sm:p-8 shadow-[var(--card-shadow)]"
      >
        <div className="mx-auto h-12 w-12 rounded-[14px] bg-[var(--accent-primary)] flex items-center justify-center shadow-sm">
          <Heart className="h-6 w-6 text-white fill-white" />
        </div>
        <h1 className="mt-4 text-center font-serif-love text-3xl tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 text-center text-sm text-[var(--text-secondary)] leading-relaxed">
            {subtitle}
          </p>
        )}
        <div className="mt-6 space-y-3.5">{children}</div>
      </motion.div>
    </main>
  );
}

export const inputCls =
  'w-full rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] transition-colors placeholder:text-[var(--text-muted)] min-h-[44px]';
export const btnCls =
  'w-full rounded-[12px] bg-[var(--accent-primary)] py-3 text-sm font-semibold text-white hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all min-h-[46px]';
