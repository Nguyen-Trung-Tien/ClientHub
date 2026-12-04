'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LocaleSwitcher } from '@/components/shared/locale-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { useLoginMutation } from '@/hooks/use-auth';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import { loginSchema, type LoginFormValues } from '@/lib/validators/auth';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}

function LoginCard(): React.ReactElement {
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const loginMutation = useLoginMutation(nextPath);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = (values: LoginFormValues): void => {
    loginMutation.mutate(values);
  };

  const emailError = errors.email?.message
    ? tAuth(`validation.${errors.email.message as 'emailRequired' | 'emailInvalid'}`)
    : undefined;
  const passwordError = errors.password?.message
    ? tAuth(`validation.${errors.password.message as 'passwordRequired'}`)
    : undefined;

  const apiErrorMessage = loginMutation.error
    ? mapErrorToMessage(loginMutation.error, tErrors)
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{tAuth('loginTitle')}</CardTitle>
        <CardDescription>{tAuth('loginSubtitle')}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {apiErrorMessage && (
            <Alert variant="destructive">{apiErrorMessage}</Alert>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {tAuth('email')}
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder={tAuth('emailPlaceholder')}
              error={emailError}
              {...register('email')}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {tAuth('password')}
            </label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder={tAuth('passwordPlaceholder')}
              error={passwordError}
              {...register('password')}
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            isLoading={loginMutation.isPending}
          >
            {loginMutation.isPending ? tAuth('signingIn') : tAuth('signIn')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage(): React.ReactElement {
  const tCommon = useTranslations('common');

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-hidden bg-[var(--bg-canvas)] px-4 py-8">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <LocaleSwitcher />
        <ThemeToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md min-w-0"
      >
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {tCommon('appName')}
          </span>
        </div>

        <React.Suspense fallback={<Card className="h-80 animate-pulse" />}>
          <LoginCard />
        </React.Suspense>
      </motion.div>
    </div>
  );
}
