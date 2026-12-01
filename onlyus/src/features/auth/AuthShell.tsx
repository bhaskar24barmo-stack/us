import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import type { ReactNode } from 'react';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="min-h-full grid place-items-center px-5 py-8 bg-ink-950 bg-midnight-radial overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="glass-premium w-full max-w-[400px] rounded-[32px] p-7 sm:p-8 shadow-2xl border border-white/15"
      >
        <div className="mx-auto h-14 w-14 rounded-2xl bg-love-gradient flex items-center justify-center shadow-glow-pink border border-white/25">
          <Heart className="h-7 w-7 text-white fill-white" />
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 text-center text-sm text-white/60 leading-relaxed">
            {subtitle}
          </p>
        )}
        <div className="mt-6 space-y-3.5">{children}</div>
      </motion.div>
    </main>
  );
}

export const inputCls =
  'w-full rounded-2xl bg-white/[0.06] border border-white/12 px-4 py-3 text-[15px] text-white outline-none focus:border-rose-400/70 transition-colors placeholder:text-white/35 min-h-[48px]';
export const btnCls =
  'w-full rounded-2xl bg-love-gradient py-3.5 text-sm font-semibold text-white shadow-glow-pink disabled:opacity-50 active:scale-[0.98] transition-all min-h-[48px]';
