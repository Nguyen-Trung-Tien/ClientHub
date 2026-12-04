import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <div className="w-full min-w-0">
        <textarea
          ref={ref}
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            'flex min-h-24 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150',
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
Textarea.displayName = 'Textarea';
