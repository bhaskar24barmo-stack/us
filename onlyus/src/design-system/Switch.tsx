import type { ReactNode } from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

/**
 * Canonical 56dp-min switch row using semantic theme variables.
 */
export function Switch({ checked, onChange, label, hint, icon, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-sunken)]/60 transition-colors text-left disabled:opacity-50"
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>}
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--text-primary)]">{label}</div>
          {hint && <div className="text-xs text-[var(--text-muted)] truncate">{hint}</div>}
        </div>
      </div>
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'bg-[var(--accent-primary)] border-transparent'
            : 'bg-[var(--surface-sunken)] border-[var(--border-strong)]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}
