import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { User, LoginCredentials, RegisterPeternakPayload } from "@/types/auth";
import { authService, EmailNotVerifiedError } from "@/services/auth";
import { clearTokens, setTokens } from "@/lib/api";

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  error: string | null;
  pendingVerificationEmail: string | null;
  requiresEmailVerification: boolean;

  // Actions
  login: (credentials: LoginCredentials) => Promise<boolean>;
  register: (payload: RegisterPeternakPayload) => Promise<boolean>;
  verifyEmail: (email: string, code: string) => Promise<boolean>;
  resendOtp: (email: string) => Promise<string | null>;
  refreshProfile: () => Promise<void>;
  updateProfile: (
    payload: Partial<Pick<User, "full_name" | "phone" | "address" | "bio" | "farm_scale">>
  ) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      refreshToken: null,
      isLoggedIn: false,
      isLoading: false,
      error: null,
      pendingVerificationEmail: null,
      requiresEmailVerification: false,

      login: async (credentials) => {
        set({ isLoading: true, error: null, requiresEmailVerification: false });
        try {
          const res = await authService.login(credentials);
          set({
            user: res.user,
            token: res.access || res.token || null,
            refreshToken: res.refresh || null,
            isLoggedIn: true,
            isLoading: false,
            error: null,
            pendingVerificationEmail: null,
            requiresEmailVerification: false,
          });
          return true;
        } catch (err: unknown) {
          if (err instanceof EmailNotVerifiedError) {
            set({
              error: err.message,
              isLoading: false,
              pendingVerificationEmail: err.email,
              requiresEmailVerification: true,
            });
            return false;
          }
          const message =
            err instanceof Error ? err.message : "Terjadi kesalahan saat masuk.";
          set({ error: message, isLoading: false });
          return false;
        }
      },

      register: async (payload) => {
        set({ isLoading: true, error: null });
        try {
          const res = await authService.registerPeternak(payload);
          set({
            isLoading: false,
            error: null,
            pendingVerificationEmail: res.email,
            requiresEmailVerification: true,
          });
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat pendaftaran.";
          set({ error: message, isLoading: false });
          return false;
        }
      },

      verifyEmail: async (email, code) => {
        set({ isLoading: true, error: null });
        try {
          const res = await authService.verifyEmail({ email, code });
          set({
            user: res.user,
            token: res.access || res.token || null,
            refreshToken: res.refresh || null,
            isLoggedIn: true,
            isLoading: false,
            error: null,
            pendingVerificationEmail: null,
            requiresEmailVerification: false,
          });
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Kode OTP tidak valid.";
          set({ error: message, isLoading: false });
          return false;
        }
      },

      resendOtp: async (email) => {
        set({ error: null });
        try {
          const res = await authService.resendOtp(email);
          return res.message;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Gagal mengirim ulang OTP.";
          set({ error: message });
          return null;
        }
      },

      refreshProfile: async () => {
        try {
          const user = await authService.getMe();
          set({ user, isLoggedIn: true });
        } catch {
          // Abaikan jika token tidak valid
        }
      },

      updateProfile: async (payload) => {
        set({ isLoading: true, error: null });
        try {
          const user = await authService.updateMe(payload);
          set({ user, isLoading: false });
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Gagal memperbarui profil.";
          set({ error: message, isLoading: false });
          return false;
        }
      },

      logout: async () => {
        set({ isLoading: true });
        try {
          await authService.logout();
        } finally {
          clearTokens();
          set({
            user: null,
            token: null,
            refreshToken: null,
            isLoggedIn: false,
            isLoading: false,
            error: null,
            pendingVerificationEmail: null,
            requiresEmailVerification: false,
          });
        }
      },

      clearError: () => set({ error: null, requiresEmailVerification: false }),
      setUser: (user) => set({ user, isLoggedIn: true }),
    }),
    {
      name: "animedix_auth_storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
        isLoggedIn: state.isLoggedIn,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.token) {
          setTokens(state.token, state.refreshToken);
        }
      },
    }
  )
);
