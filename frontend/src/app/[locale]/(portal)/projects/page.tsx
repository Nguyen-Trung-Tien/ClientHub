'use client';

import * as React from 'react';
import { FolderKanban } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/empty-state';
import { Link } from '@/i18n/navigation';

export default function ProjectsPlaceholderPage(): React.ReactElement {
  const t = useTranslations('placeholders');

  return (
    <div className="mx-auto max-w-4xl py-6">
      <EmptyState
        icon={FolderKanban}
        title={t('projectsTitle')}
        description={t('projectsDescription')}
        action={
          <Button asChild variant="outline">
            <Link href="/">{t('backToDashboard')}</Link>
          </Button>
        }
      />
    </div>
  );
}
