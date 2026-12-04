'use client';

import * as React from 'react';
import {
  FolderKanban,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/sheet';
import { Link, usePathname } from '@/i18n/navigation';
import type { UserRole } from '@/lib/api/auth';
import { cn } from '@/lib/utils/cn';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';

interface NavItem {
  href: string;
  labelKey: 'dashboard' | 'projects' | 'auditLogs' | 'users' | 'settings';
  Icon: LucideIcon;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', labelKey: 'dashboard', Icon: LayoutDashboard },
  { href: '/projects', labelKey: 'projects', Icon: FolderKanban },
  {
    href: '/audit-logs',
    labelKey: 'auditLogs',
    Icon: ScrollText,
    roles: ['SUPER_ADMIN', 'PROJECT_MANAGER'],
  },
  {
    href: '/users',
    labelKey: 'users',
    Icon: Users,
    roles: ['SUPER_ADMIN', 'PROJECT_MANAGER'],
  },
  { href: '/settings', labelKey: 'settings', Icon: Settings },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNavList({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}): React.ReactElement {
  const pathname = usePathname();
  const tNav = useTranslations('nav');
  const user = useAuthStore((s) => s.user);

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.roles || !user) return true;
    return item.roles.includes(user.role);
  });

  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-3">
      {visibleItems.map((item) => {
        const active = isRouteActive(pathname, item.href);
        const Icon = item.Icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? tNav(item.labelKey) : undefined}
            className={cn(
              'relative flex min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
              collapsed && 'justify-center px-2',
            )}
          >
            {active && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
              />
            )}
            <Icon
              className="relative z-10 h-5 w-5 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {!collapsed && (
              <span className="relative z-10 min-w-0 truncate">
                {tNav(item.labelKey)}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar(): React.ReactElement {
  const tCommon = useTranslations('common');
  const tNav = useTranslations('nav');
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const mobileOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileOpen = useUiStore((s) => s.setMobileSidebarOpen);

  return (
    <>
      <aside
        className={cn(
          'hidden md:flex shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] transition-[width] duration-200',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div
          className={cn(
            'flex h-14 shrink-0 items-center border-b border-[var(--border-default)] px-3',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight text-[var(--text-primary)]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            {!collapsed && <span className="truncate">{tCommon('appName')}</span>}
          </Link>

          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              aria-label={tNav('collapseSidebar')}
              title={tNav('collapseSidebar')}
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>

        <SidebarNavList collapsed={collapsed} />

        {collapsed && (
          <div className="flex justify-center border-t border-[var(--border-default)] p-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              aria-label={tNav('expandSidebar')}
              title={tNav('expandSidebar')}
            >
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        )}
      </aside>

      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent side="left" closeLabel={tCommon('close')} className="max-w-72 p-0">
          <DrawerTitle className="sr-only">{tCommon('appName')}</DrawerTitle>
          <div className="flex h-14 shrink-0 items-center border-b border-[var(--border-default)] px-4">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight text-[var(--text-primary)]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
                <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="truncate">{tCommon('appName')}</span>
            </Link>
          </div>
          <SidebarNavList collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </DrawerContent>
      </Drawer>
    </>
  );
}
