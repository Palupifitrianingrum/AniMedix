import {
  AuthResponse,
  ForgotPasswordPayload,
  LoginCredentials,
  RegisterPeternakPayload,
  RegisterResponse,
  ResetPasswordPayload,
  User,
  VerifyEmailPayload,
} from "@/types/auth";

export class EmailNotVerifiedError extends Error {
  code = "email_not_verified" as const;
  email: string;

  constructor(email: string, message = "Email Anda belum diverifikasi. Silakan masukkan kode OTP.") {
    super(message);
    this.name = "EmailNotVerifiedError";
    this.email = email;
  }
}

// Default Mock User sesuai data di wireframe (Prabowo Subianto)
export const MOCK_USER: User = {
  id: "usr-001-prabowo",
  full_name: "Prabowo Subianto",
  username: "prabowo",
  email: "prabowosubianto@gmail.com",
  phone: "081234567890",
  role: "peternak",
  farm_scale: "menengah",
  address: "Bojong Koneng, Babakan Madang, Bogor",
  email_verified: true,
};

// Mock User Administrator
export const MOCK_ADMIN_USER: User = {
  id: "usr-admin-001",
  full_name: "Administrator AniMedix",
  username: "admin",
  email: "admin@animedix.id",
  phone: "081199887766",
  role: "admin",
  address: "Kantor Operasional AniMedix, Jakarta",
  email_verified: true,
};

// Simpan pendaftaran mock sementara sebelum verifikasi OTP (di memori browser)
const pendingRegistrations = new Map<string, User>();
const MOCK_OTP_CODE = "123456";

/**
 * Auth Service Layer (Mock).
 * Mengikuti kontrak endpoint Django di FLOW_APLIKASI.md:
 * - POST /api/auth/login/ { login, password }
 * - POST /api/auth/register/ { username, full_name, email, password, role, phone?, farm_scale? }
 * - POST /api/auth/verify-email/ { email, code }
 * - POST /api/auth/resend-otp/ { email }
 * - POST /api/auth/forgot-password/ { email }
 * - POST /api/auth/reset-password/ { email, code, new_password }
 */
export const authService = {
  /**
   * Login User ({ login, password })
   */
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    await new Promise((resolve) => setTimeout(resolve, 400));

    if (!credentials.login || !credentials.password) {
      throw new Error("Username/Email dan kata sandi wajib diisi.");
    }

    if (credentials.password.length < 4) {
      throw new Error("Kata sandi minimal 4 karakter.");
    }

    const input = credentials.login.toLowerCase().trim();

    // Simulasi HTTP 403 email_not_verified untuk akun yang belum verifikasi OTP
    if (input === "unverified@animedix.id" || pendingRegistrations.has(input)) {
      throw new EmailNotVerifiedError(input);
    }

    const isAdmin =
      input === "admin" ||
      input === "admin@animedix.id" ||
      input.startsWith("admin");

    if (isAdmin) {
      return {
        user: MOCK_ADMIN_USER,
        token: "mock-jwt-token-animedix-admin-9999",
      };
    }

    const loggedUser: User = {
      ...MOCK_USER,
      email: credentials.login.includes("@")
        ? credentials.login
        : `${credentials.login}@gmail.com`,
      username: credentials.login.split("@")[0].toLowerCase(),
      role: "peternak",
      email_verified: true,
    };

    return {
      user: loggedUser,
      token: "mock-jwt-token-animedix-12345",
    };
  },

  /**
   * Register Peternak (tanpa nik, mengarahkan ke OTP sebelum auto-login)
   */
  async registerPeternak(
    payload: RegisterPeternakPayload
  ): Promise<RegisterResponse> {
    await new Promise((resolve) => setTimeout(resolve, 500));

    if (!payload.username || !payload.full_name || !payload.email || !payload.password) {
      throw new Error("Username, nama lengkap, email, dan kata sandi wajib diisi.");
    }

    if (payload.password.length < 8) {
      throw new Error("Kata sandi minimal 8 karakter.");
    }

    const normalizedEmail = payload.email.toLowerCase().trim();
    const newUser: User = {
      id: `usr-${Date.now()}`,
      full_name: payload.full_name.trim(),
      username: payload.username.toLowerCase().trim(),
      email: normalizedEmail,
      phone: payload.phone,
      address: payload.address,
      role: "peternak",
      farm_scale: payload.farm_scale ?? "kecil",
      email_verified: false,
    };

    pendingRegistrations.set(normalizedEmail, newUser);

    return {
      message: "Kode OTP 6 digit telah dikirim ke email Anda.",
      email: normalizedEmail,
    };
  },

  /**
   * Verifikasi OTP Email -> Auto-login
   */
  async verifyEmail(payload: VerifyEmailPayload): Promise<AuthResponse> {
    await new Promise((resolve) => setTimeout(resolve, 400));

    const email = payload.email.toLowerCase().trim();
    if (!email || !payload.code.trim()) {
      throw new Error("Email dan kode OTP wajib diisi.");
    }

    if (payload.code.trim() !== MOCK_OTP_CODE) {
      throw new Error("Kode OTP tidak valid. Gunakan kode demo 123456.");
    }

    const pendingUser = pendingRegistrations.get(email);
    pendingRegistrations.delete(email);

    const verifiedUser: User = pendingUser
      ? { ...pendingUser, email_verified: true }
      : {
          ...MOCK_USER,
          email,
          username: email.split("@")[0],
          email_verified: true,
        };

    return {
      user: verifiedUser,
      token: `mock-jwt-token-${Date.now()}`,
    };
  },

  /**
   * Kirim Ulang OTP Email
   */
  async resendOtp(email: string): Promise<{ message: string }> {
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!email.trim()) {
      throw new Error("Email wajib diisi.");
    }
    return {
      message: `Kode OTP baru telah dikirim ke ${email}.`,
    };
  },

  /**
   * Lupa Password - kirim OTP reset password
   */
  async forgotPassword(payload: ForgotPasswordPayload): Promise<{ message: string }> {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!payload.email.trim()) {
      throw new Error("Email wajib diisi.");
    }
    return {
      message: "Jika email terdaftar, kode reset password telah dikirim.",
    };
  },

  /**
   * Reset Password dengan OTP 6 digit
   */
  async resetPassword(payload: ResetPasswordPayload): Promise<{ message: string }> {
    await new Promise((resolve) => setTimeout(resolve, 450));
    if (!payload.email.trim() || !payload.code.trim() || !payload.new_password) {
      throw new Error("Email, kode OTP, dan kata sandi baru wajib diisi.");
    }
    if (payload.code.trim() !== MOCK_OTP_CODE) {
      throw new Error("Kode OTP tidak valid. Gunakan kode demo 123456.");
    }
    if (payload.new_password.length < 8) {
      throw new Error("Kata sandi baru minimal 8 karakter.");
    }
    return {
      message: "Password berhasil direset. Silakan login kembali.",
    };
  },

  /**
   * Logout User
   */
  async logout(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 200));
  },
};
