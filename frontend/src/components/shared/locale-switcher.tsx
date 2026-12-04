'use client';

import * as React from 'react';
import { Languages } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/routing';

export function LocaleSwitcher(): React.ReactElement {
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const tLang = useTranslations('common.language');

  const nextLocale: AppLocale = locale === 'vi' ? 'en' : 'vi';
  const ariaLabel = locale === 'vi' ? tLang('switchToEn') : tLang('switchToVi');

  const handleSwitch = (): void => {
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={handleSwitch}
      className="gap-1.5 font-mono text-xs uppercase"
    >
      <Languages className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      <span>{locale.toUpperCase()}</span>
    </Button>
  );
}
