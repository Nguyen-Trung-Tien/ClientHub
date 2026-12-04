import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';

interface PortalLayoutProps {
  children: ReactNode;
}

export default function PortalLayout({ children }: PortalLayoutProps): ReactNode {
  return <AppShell>{children}</AppShell>;
}
