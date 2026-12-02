export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  role: "peternak" | "dokter" | "admin";
  farm_scale?: "kecil" | "menengah" | "besar";
  address?: string;
  username?: string;
  email_verified?: boolean;
  avatarUrl?: string;
}

export interface LoginCredentials {
  login: string;
  password: string;
}

export interface RegisterPeternakPayload {
  // Step 1: Data Personal
  full_name: string;
  address: string;
  phone: string;

  // Step 2: Data Akun
  username: string;
  email: string;
  password: string;
  farm_scale?: "kecil" | "menengah" | "besar";
}

export interface RegisterResponse {
  message: string;
  email: string;
}

export interface VerifyEmailPayload {
  email: string;
  code: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  code: string;
  new_password: string;
}

export interface AuthResponse {
  user: User;
  token?: string;
}
