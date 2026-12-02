import {
  apiFetch,
  ApiError,
  clearTokens,
  getRefreshToken,
  setTokens,
} from "@/lib/api";
import {
  AuthResponse,
  ForgotPasswordPayload,
  LoginCredentials,
  RegisterPeternakPayload,
  RegisterResponse,
  ResetPasswordPayload,
  User,
  UserPreferences,
  VerifyEmailPayload,
} from "@/types/auth";

export class EmailNotVerifiedError extends Error {
  code = "email_not_verified" as const;
  email: string;

  constructor(
    email: string,
    message = "Email Anda belum diverifikasi. Silakan masukkan kode OTP."
  ) {
    super(message);
    this.name = "EmailNotVerifiedError";
    this.email = email;
  }
}

export const authService = {
  /**
   * POST /api/auth/login/ { login, password }
   */
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const data = await apiFetch<{
        access: string;
        refresh: string;
        user: User;
      }>("/api/auth/login/", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          login: credentials.login.trim(),
          password: credentials.password,
        }),
      });

      setTokens(data.access, data.refresh);
      return {
        user: { ...data.user, avatarUrl: data.user.avatar || undefined },
        token: data.access,
        access: data.access,
        refresh: data.refresh,
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.code === "email_not_verified") {
        throw new EmailNotVerifiedError(credentials.login.trim(), err.message);
      }
      throw err;
    }
  },

  /**
   * POST /api/auth/register/
   */
  async registerPeternak(
    payload: RegisterPeternakPayload
  ): Promise<RegisterResponse> {
    const body: Record<string, unknown> = {
      username: payload.username.trim().toLowerCase(),
      full_name: payload.full_name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      role: payload.role ?? "peternak",
    };
    if (payload.phone?.trim()) body.phone = payload.phone.trim();
    if ((payload.role ?? "peternak") === "peternak" && payload.farm_scale) {
      body.farm_scale = payload.farm_scale;
    }

    const res = await apiFetch<{ detail?: string; user?: User }>(
      "/api/auth/register/",
      {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(body),
      }
    );

    return {
      detail: res.detail,
      message: res.detail || "Kode OTP 6 digit telah dikirim ke email Anda.",
      email: res.user?.email || payload.email.trim().toLowerCase(),
      user: res.user,
    };
  },

  /**
   * POST /api/auth/verify-email/ { email, code }
   */
  async verifyEmail(payload: VerifyEmailPayload): Promise<AuthResponse> {
    const data = await apiFetch<{
      access: string;
      refresh: string;
      user: User;
    }>("/api/auth/verify-email/", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        code: payload.code.trim(),
      }),
    });

    setTokens(data.access, data.refresh);
    return {
      user: { ...data.user, avatarUrl: data.user.avatar || undefined },
      token: data.access,
      access: data.access,
      refresh: data.refresh,
    };
  },

  /**
   * POST /api/auth/resend-otp/ { email }
   */
  async resendOtp(email: string): Promise<{ message: string }> {
    const res = await apiFetch<{ detail?: string }>("/api/auth/resend-otp/", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    return {
      message: res.detail || `Kode OTP baru telah dikirim ke ${email}.`,
    };
  },

  /**
   * POST /api/auth/forgot-password/ { email }
   */
  async forgotPassword(
    payload: ForgotPasswordPayload
  ): Promise<{ message: string }> {
    const res = await apiFetch<{ detail?: string }>(
      "/api/auth/forgot-password/",
      {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: payload.email.trim().toLowerCase() }),
      }
    );
    return {
      message:
        res.detail || "Jika email terdaftar, kode reset password telah dikirim.",
    };
  },

  /**
   * POST /api/auth/reset-password/ { email, code, new_password }
   */
  async resetPassword(
    payload: ResetPasswordPayload
  ): Promise<{ message: string }> {
    const res = await apiFetch<{ detail?: string }>(
      "/api/auth/reset-password/",
      {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({
          email: payload.email.trim().toLowerCase(),
          code: payload.code.trim(),
          new_password: payload.new_password,
        }),
      }
    );
    return {
      message:
        res.detail || "Password berhasil direset. Silakan login kembali.",
    };
  },

  /**
   * POST /api/auth/logout/ { refresh }
   */
  async logout(): Promise<void> {
    const refresh = getRefreshToken();
    try {
      if (refresh) {
        await apiFetch("/api/auth/logout/", {
          method: "POST",
          body: JSON.stringify({ refresh }),
        });
      }
    } catch {
      // Tetap bersihkan token lokal meskipun logout server gagal
    } finally {
      clearTokens();
    }
  },

  /**
   * GET /api/users/me/
   */
  async getMe(): Promise<User> {
    const user = await apiFetch<User>("/api/users/me/");
    return { ...user, avatarUrl: user.avatar || undefined };
  },

  /**
   * PATCH /api/users/me/
   */
  async updateMe(
    payload: Partial<Pick<User, "full_name" | "phone" | "address" | "bio" | "farm_scale">>
  ): Promise<User> {
    const user = await apiFetch<User>("/api/users/me/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return { ...user, avatarUrl: user.avatar || undefined };
  },

  /**
   * PATCH /api/users/me/ (multipart avatar upload)
   */
  async uploadAvatar(file: File): Promise<User> {
    const form = new FormData();
    form.append("avatar", file);
    const user = await apiFetch<User>("/api/users/me/", {
      method: "PATCH",
      body: form,
    });
    return { ...user, avatarUrl: user.avatar || undefined };
  },

  /**
   * POST /api/users/me/password/
   */
  async changePassword(payload: {
    current_password: string;
    new_password: string;
  }): Promise<{ detail: string }> {
    return apiFetch<{ detail: string }>("/api/users/me/password/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * GET /api/users/me/preferences/
   */
  async getPreferences(): Promise<UserPreferences> {
    return apiFetch<UserPreferences>("/api/users/me/preferences/");
  },

  /**
   * PATCH /api/users/me/preferences/
   */
  async updatePreferences(
    payload: Partial<Omit<UserPreferences, "updated_at">>
  ): Promise<UserPreferences> {
    return apiFetch<UserPreferences>("/api/users/me/preferences/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};
