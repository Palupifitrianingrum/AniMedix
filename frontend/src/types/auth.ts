export interface VetProfile {
  str_number?: string;
  sip_number?: string;
  city?: string;
  specialization?: string;
  experience_years?: number;
  fee?: number | null;
  verification_status?: "pending" | "verified" | "revision" | "rejected";
  rejection_reason?: string;
  revision_note?: string;
  submitted_at?: string | null;
  documents?: { str: boolean; sip: boolean; diploma: boolean };
  clinic?: string | null;
}

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  role: "peternak" | "dokter" | "admin";
  farm_scale?: "kecil" | "menengah" | "besar";
  address?: string;
  bio?: string;
  avatar?: string | null;
  username?: string;
  email_verified?: boolean;
  avatarUrl?: string;
  vet_profile?: VetProfile;
}

export interface LoginCredentials {
  login: string;
  password: string;
}

export interface RegisterPeternakPayload {
  full_name: string;
  address?: string;
  phone?: string;
  username: string;
  email: string;
  password: string;
  role?: "peternak" | "dokter";
  farm_scale?: "kecil" | "menengah" | "besar";
}

export interface RegisterResponse {
  detail?: string;
  message?: string;
  email: string;
  user?: User;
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
  access?: string;
  refresh?: string;
}

export interface UserPreferences {
  notify_email: boolean;
  notify_push: boolean;
  profile_public: boolean;
  language: "id" | "en";
  updated_at?: string;
}
