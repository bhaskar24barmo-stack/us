export interface TabOption<T extends string> {
  id: T;
  label: string;
}

export interface TabsProps<T extends string> {
  value: T;
  options: Array<TabOption<T>>;
  onChange: (next: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ value, options, onChange, className = '' }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`grid p-1 rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-semibold gap-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-[38px] px-3 py-1.5 rounded-[9px] transition-colors truncate ${
              active
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
