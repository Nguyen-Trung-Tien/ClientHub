import { redirect } from '@/i18n/navigation';

export default async function DashboardAliasPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<never> {
  const { locale } = await params;
  redirect({ href: '/', locale });
  throw new Error('Unreachable redirect');
}
