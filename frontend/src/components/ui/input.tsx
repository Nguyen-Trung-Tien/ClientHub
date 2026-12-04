import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', error, ...props }, ref) => {
    return (
      <div className="w-full min-w-0">
        <input
          ref={ref}
          type={type}
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            'flex min-h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150',
            'hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)] focus-visible:border-[var(--accent-brand)]',
            'disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60',
            error && 'border-rose-500 focus-visible:ring-rose-500',
            className,
          )}
          {...props}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';
