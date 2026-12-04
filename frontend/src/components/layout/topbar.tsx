'use client';

import * as React from 'react';
import { Bell, ChevronRight, LogOut, Menu, Settings, User as UserIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { LocaleSwitcher } from '@/components/shared/locale-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { useLogoutMutation } from '@/hooks/use-auth';
import { Link, usePathname } from '@/i18n/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';

function useBreadcrumbLabel(segment: string): string {
  const tNav = useTranslations('nav');
  switch (segment) {
    case 'projects':
      return tNav('projects');
    case 'audit-logs':
      return tNav('auditLogs');
    case 'users':
      return tNav('users');
    case 'settings':
      return tNav('settings');
    default:
      return segment;
  }
}

function Breadcrumb(): React.ReactElement {
  const pathname = usePathname();
  const tNav = useTranslations('nav');
  const segments = pathname.split('/').filter(Boolean);
  const firstSegment = segments[0];
  const firstLabel = useBreadcrumbLabel(firstSegment ?? '');

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
      <Link
        href="/"
        className="truncate font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
      >
        {tNav('dashboard')}
      </Link>
      {firstSegment && (
        <>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate font-semibold text-[var(--text-primary)]">
            {firstLabel}
          </span>
        </>
      )}
    </nav>
  );
}

export function Topbar(): React.ReactElement {
  const tNav = useTranslations('nav');
  const tAuth = useTranslations('auth');
  const tRoles = useTranslations('roles');
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const user = useAuthStore((s) => s.user);
  const logoutMutation = useLogoutMutation();

  const initials = user?.fullName
    ? user.fullName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')
    : 'CH';

  return (
    <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden shrink-0"
          onClick={() => setMobileSidebarOpen(true)}
          aria-label={tNav('openMenu')}
        >
          <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </Button>
        <Breadcrumb />
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <LocaleSwitcher />
        <ThemeToggle />

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tNav('notifications')}
              title={tNav('notifications')}
            >
              <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {tNav('notifications')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {tNav('notificationsEmpty')}
              </p>
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              aria-label={tNav('userMenu')}
              className="ml-1 max-w-[11rem] gap-2 px-2.5"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] font-mono text-xs font-semibold text-[var(--text-primary)]">
                {initials}
              </span>
              <span className="hidden min-w-0 truncate sm:inline">
                {user?.fullName ?? tNav('userMenu')}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {user && (
              <>
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {user.email}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                    {tRoles(user.role)}
                  </p>
                </div>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem asChild>
              <Link href="/settings" className="flex w-full items-center gap-2">
                <UserIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{tNav('profile')}</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings" className="flex w-full items-center gap-2">
                <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{tNav('settings')}</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate(false)}
              className="text-rose-600 focus:text-rose-600 dark:text-rose-400 dark:focus:text-rose-400"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{tAuth('logout')}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
