'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CommandPalette } from '@/components/shared/command-palette';
import { ErrorBoundary } from '@/components/shared/error-boundary';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { useMeQuery } from '@/hooks/use-auth';
import { useNotificationStream } from '@/hooks/use-notification-stream';
import { useRouter } from '@/i18n/navigation';
import { registerUnauthorizedHandler } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps): React.ReactElement {
  const router = useRouter();
  const tCommon = useTranslations('common');
  const tAuth = useTranslations('auth');
  const setUser = useAuthStore((s) => s.setUser);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const meQuery = useMeQuery(true);
  useNotificationStream();

  React.useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearAuth();
      toast.error(tAuth('sessionExpired'));
      router.replace('/login');
    });

    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [clearAuth, router, tAuth]);

  React.useEffect(() => {
    if (meQuery.data?.user) {
      setUser(meQuery.data.user);
    }
  }, [meQuery.data, setUser]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          <ErrorBoundary
            fallbackTitle={tCommon('errorTitle')}
            fallbackDescription={tCommon('errorDescription')}
            retryLabel={tCommon('retry')}
          >
            {children}
          </ErrorBoundary>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
