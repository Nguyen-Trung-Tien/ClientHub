'use client';

import * as React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AuditLogsPanel } from '@/components/features/audit-logs/audit-logs-panel';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useAuthStore } from '@/stores/auth-store';

export default function AuditLogsPage(): React.ReactElement {
  const tAudit = useTranslations('auditLogs');
  const tNav = useTranslations('nav');
  const user = useAuthStore((s) => s.user);

  const canViewAuditLogs =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {tAudit('title')}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {tAudit('subtitle')}
        </p>
      </div>

      {canViewAuditLogs ? (
        <AuditLogsPanel />
      ) : (
        <EmptyState
          icon={ShieldAlert}
          title={tAudit('forbiddenTitle')}
          description={tAudit('forbiddenDescription')}
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard">{tNav('dashboard')}</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
