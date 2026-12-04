import { type ReactNode, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  showClose?: boolean;
}

export function Sheet({ open, onClose, title, children, showClose = true }: SheetProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Dialog'}
          style={{ zIndex: 'var(--z-overlay)' }}
          className="fixed inset-0 flex items-end md:items-center justify-center md:p-6 select-none"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Mobile Drawer -> Desktop Centered Dialog */}
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[480px] md:max-w-lg rounded-t-[24px] md:rounded-[20px] bg-[var(--surface-elevated)] border border-[var(--border-strong)] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pb-5 max-h-[88vh] flex flex-col overflow-hidden shadow-[var(--card-shadow)]"
          >
            {/* Mobile Grab Handle */}
            <div className="md:hidden w-10 h-1 rounded-full bg-[var(--text-muted)] opacity-35 mx-auto mb-3 shrink-0" />

            {/* Header */}
            {(title || showClose) && (
              <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                {title ? (
                  <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">{title}</h3>
                ) : (
                  <div />
                )}
                {showClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {/* Content */}
            <div className="flex-1 overflow-y-auto no-scrollbar">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
