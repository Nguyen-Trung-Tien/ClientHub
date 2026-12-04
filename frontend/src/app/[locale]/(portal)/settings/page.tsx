'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { LocaleSwitcher } from '@/components/shared/locale-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';

export default function SettingsPlaceholderPage(): React.ReactElement {
  const tPlaceholders = useTranslations('placeholders');
  const tCommon = useTranslations('common');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{tPlaceholders('settingsTitle')}</CardTitle>
          <CardDescription>{tPlaceholders('settingsDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-default)] p-4">
            <span className="text-sm font-medium">{tCommon('theme.label')}</span>
            <ThemeToggle />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-default)] p-4">
            <span className="text-sm font-medium">{tCommon('language.label')}</span>
            <LocaleSwitcher />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
