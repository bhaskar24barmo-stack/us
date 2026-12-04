import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, icon, id, className = '', ...props }, ref) => {
    const autoId = useId();
    const fieldId = id ?? autoId;
    const errorId = `${fieldId}-err`;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label htmlFor={fieldId} className="block text-xs font-semibold text-[var(--text-secondary)] pl-0.5">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {icon && (
            <div className="absolute left-3.5 pointer-events-none text-[var(--text-muted)]">{icon}</div>
          )}
          <input
            ref={ref}
            id={fieldId}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={`w-full rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] min-h-[44px] ${
              icon ? 'pl-10' : ''
            } ${error ? 'border-[var(--semantic-danger)] focus:border-[var(--semantic-danger)]' : ''} ${className}`}
            {...props}
          />
        </div>
        {error ? (
          <p id={errorId} className="text-xs text-[var(--text-danger)] pl-0.5 font-medium">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[var(--text-muted)] pl-0.5">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, id, className = '', ...props }, ref) => {
    const autoId = useId();
    const fieldId = id ?? autoId;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label htmlFor={fieldId} className="block text-xs font-semibold text-[var(--text-secondary)] pl-0.5">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] ${
            error ? 'border-[var(--semantic-danger)]' : ''
          } ${className}`}
          {...props}
        />
        {error && <p className="text-xs text-[var(--text-danger)] pl-0.5 font-medium">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, id, className = '', children, ...props }, ref) => {
    const autoId = useId();
    const fieldId = id ?? autoId;

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label htmlFor={fieldId} className="block text-xs font-semibold text-[var(--text-secondary)] pl-0.5">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-[12px] bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] outline-none transition-colors duration-150 focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--focus-ring)] min-h-[44px] ${
            error ? 'border-[var(--semantic-danger)]' : ''
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs text-[var(--text-danger)] pl-0.5 font-medium">{error}</p>}
      </div>
    );
  }
);

Select.displayName = 'Select';
