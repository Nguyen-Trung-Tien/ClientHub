import { create } from 'zustand';
import type { UserSummary } from '@/lib/api/auth';

interface AuthState {
  user: UserSummary | null;
  isAuthenticated: boolean;
  setUser: (user: UserSummary | null) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  setUser: (user): void =>
    set({
      user,
      isAuthenticated: user !== null,
    }),
  clearAuth: (): void =>
    set({
      user: null,
      isAuthenticated: false,
    }),
}));
