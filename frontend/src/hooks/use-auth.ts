'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { getMeApi, loginApi, logoutApi, type UserProfile, type UserSummary } from '@/lib/api/auth';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import type { LoginFormValues } from '@/lib/validators/auth';
import { useAuthStore } from '@/stores/auth-store';

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

export function useMeQuery(enabled = true) {
  return useQuery<{ user: UserProfile }>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: ({ signal }) => getMeApi(signal),
    enabled,
    retry: false,
    staleTime: 60 * 1000,
  });
}

export function useLoginMutation(redirectTo = '/') {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');

  return useMutation<{ user: UserSummary }, unknown, LoginFormValues>({
    mutationFn: loginApi,
    onSuccess: (data): void => {
      setUser(data.user);
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      toast.success(tAuth('loginSuccess'));
      router.replace(redirectTo);
      router.refresh();
    },
    onError: (err): void => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });
}

export function useLogoutMutation() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const tAuth = useTranslations('auth');
  const tErrors = useTranslations('errors');

  return useMutation<{ loggedOut: true }, unknown, boolean | undefined>({
    mutationFn: (allDevices = false) => logoutApi(allDevices),
    onSuccess: (): void => {
      clearAuth();
      queryClient.clear();
      toast.success(tAuth('logoutSuccess'));
      router.replace('/login');
      router.refresh();
    },
    onError: (err): void => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });
}
