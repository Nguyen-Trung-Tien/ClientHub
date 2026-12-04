'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  FileText,
  FolderKanban,
  Languages,
  LayoutDashboard,
  Moon,
  ScrollText,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { Modal, ModalContent, ModalTitle } from '@/components/ui/dialog';
import { usePathname, useRouter } from '@/i18n/navigation';
import { dashboardApi } from '@/lib/api/dashboard';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';

export function CommandPalette(): React.ReactElement {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const pathname = usePathname();
  const locale = useLocale();
  const { resolvedTheme, setTheme } = useTheme();

  const tNav = useTranslations('nav');
  const tCmd = useTranslations('commandPalette');
  const tCommon = useTranslations('common');

  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(!useUiStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  const searchQuery = useQuery({
    queryKey: ['dashboard-search', debouncedSearch],
    queryFn: () => dashboardApi.search(debouncedSearch),
    enabled: open && debouncedSearch.length > 0,
    staleTime: 10_000,
  });

  const navigate = (href: string): void => {
    setOpen(false);
    setSearch('');
    router.push(href);
  };

  const switchLocale = (nextLocale: 'vi' | 'en'): void => {
    setOpen(false);
    setSearch('');
    router.replace(pathname, { locale: nextLocale });
  };

  const toggleTheme = (): void => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
    setOpen(false);
  };

  const canViewAuditLogs =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';
  const canViewUsers =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';

  const projects = searchQuery.data?.projects ?? [];
  const deliverables = searchQuery.data?.deliverables ?? [];

  return (
    <Modal open={open} onOpenChange={setOpen}>
      <ModalContent className="z-[70] max-w-xl overflow-hidden p-0 gap-0">
        <ModalTitle className="sr-only">{tCmd('title')}</ModalTitle>
        <Command
          shouldFilter={debouncedSearch.length === 0}
          className="flex flex-col bg-[var(--bg-elevated)] text-[var(--text-primary)]"
        >
          <div className="flex items-center border-b border-[var(--border-default)] px-3">
            <Search
              className="mr-2 h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Command.Input
              value={search}
              onValueChange={setSearch}
              placeholder={tNav('commandPalettePlaceholder')}
              className="flex h-11 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="hidden sm:inline-flex items-center rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-[var(--text-secondary)]">
              {searchQuery.isFetching ? tCommon('loading') : tCmd('noResults')}
            </Command.Empty>

            {projects.length > 0 && (
              <Command.Group
                heading={tCmd('groups.projects')}
                className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {projects.map((project) => (
                  <Command.Item
                    key={project.id}
                    value={`project-${project.code}-${project.name}`}
                    onSelect={() => navigate(`/projects/${project.id}`)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
                  >
                    <FolderKanban
                      className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs text-[var(--text-secondary)]">
                      {project.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {project.name}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {deliverables.length > 0 && (
              <Command.Group
                heading={tCmd('groups.deliverables')}
                className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {deliverables.map((dlv) => (
                  <Command.Item
                    key={dlv.id}
                    value={`deliverable-${dlv.code}-${dlv.title}`}
                    onSelect={() =>
                      navigate(`/projects/${dlv.projectId}?deliverableId=${dlv.id}`)
                    }
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
                  >
                    <FileText
                      className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs text-[var(--text-secondary)]">
                      {dlv.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {dlv.title}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {dlv.projectCode}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group
              heading={tCmd('groups.navigation')}
              className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              <Command.Item
                value="nav-dashboard"
                onSelect={() => navigate('/')}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
              >
                <LayoutDashboard className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>{tNav('dashboard')}</span>
              </Command.Item>
              <Command.Item
                value="nav-projects"
                onSelect={() => navigate('/projects')}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
              >
                <FolderKanban className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>{tNav('projects')}</span>
              </Command.Item>
              {canViewAuditLogs && (
                <Command.Item
                  value="nav-audit-logs"
                  onSelect={() => navigate('/audit-logs')}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
                >
                  <ScrollText className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tNav('auditLogs')}</span>
                </Command.Item>
              )}
              {canViewUsers && (
                <Command.Item
                  value="nav-users"
                  onSelect={() => navigate('/users')}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
                >
                  <Users className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tNav('users')}</span>
                </Command.Item>
              )}
              <Command.Item
                value="nav-settings"
                onSelect={() => navigate('/settings')}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
              >
                <Settings className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>{tNav('settings')}</span>
              </Command.Item>
            </Command.Group>

            <Command.Group
              heading={tCmd('groups.preferences')}
              className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              <Command.Item
                value="action-toggle-theme"
                onSelect={toggleTheme}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{tCmd('toggleTheme')}</span>
              </Command.Item>
              <Command.Item
                value="action-switch-locale-vi"
                onSelect={() => switchLocale(locale === 'vi' ? 'en' : 'vi')}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-[var(--text-primary)] aria-selected:bg-[var(--bg-subtle)]"
              >
                <Languages className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {locale === 'vi' ? tCmd('switchToEnglish') : tCmd('switchToVietnamese')}
                </span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </ModalContent>
    </Modal>
  );
}
