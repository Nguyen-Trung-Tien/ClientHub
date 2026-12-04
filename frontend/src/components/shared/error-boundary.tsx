'use client';

import * as React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  className,
}: ErrorStateProps): React.ReactElement {
  const tCommon = useTranslations('common');

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center dark:border-rose-900/70 dark:bg-rose-950/30',
        className,
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-400">
        <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
        {title ?? tCommon('errorTitle')}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">
        {description ?? tCommon('errorDescription')}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{retryLabel ?? tCommon('retry')}</span>
        </Button>
      )}
    </div>
  );
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackDescription?: string;
  retryLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center dark:border-rose-900/70 dark:bg-rose-950/30"
        >
          <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400" strokeWidth={1.75} />
          <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            {this.props.fallbackTitle ?? 'Something went wrong'}
          </h3>
          {this.props.fallbackDescription && (
            <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">
              {this.props.fallbackDescription}
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={this.handleReset}
          >
            {this.props.retryLabel ?? 'Retry'}
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
