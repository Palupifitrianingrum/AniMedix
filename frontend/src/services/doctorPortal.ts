import { apiFetch, unwrapList } from "@/lib/api";

export type VerificationStatus = "pending" | "verified" | "revision" | "rejected";

export interface VetVerificationDocument {
  id?: string | number;
  doc_type?: string;
  file?: string;
  uploaded_at?: string;
}

export interface VetVerificationStatus {
  id?: number | string;
  str_number: string;
  sip_number: string;
  verification_status: VerificationStatus;
  rejection_reason?: string;
  revision_note?: string;
  submitted_at?: string | null;
  documents?: VetVerificationDocument[];
}

export interface ApiPayment {
  id: string;
  order_id: string;
  amount: string | number;
  vet_commission: string | number;
  status: "pending" | "paid" | "expired" | "refunded";
  qris_url?: string;
  expires_at?: string | null;
  paid_at?: string | null;
  is_disbursed: boolean;
  disbursed_at?: string | null;
}

export interface ApiAnimalBrief {
  id?: string;
  species?: string;
  name_or_code?: string;
  breed?: string;
  age_group?: string;
  history?: string;
  photo?: string | null;
}

export interface ApiConsultation {
  id: string;
  user: string;
  user_name: string;
  user_phone?: string;
  vet: string;
  vet_name: string;
  animal: string | ApiAnimalBrief | null;
  animal_detail?: ApiAnimalBrief | null;
  notes: string;
  rejection_reason?: string;
  status: "menunggu" | "berlangsung" | "selesai" | "ditolak";
  created_at: string;
  started_at?: string | null;
  ended_at?: string | null;
  payment: ApiPayment | null;
  review?: {
    id: string;
    rating: number;
    comment: string;
    created_at: string;
  } | null;
}

export interface ApiChatMessage {
  id: string;
  sender: string;
  sender_name: string;
  message: string;
  sent_at: string;
}

export interface ApiNotification {
  id: string;
  title: string;
  message: string;
  type?: string;
  is_read: boolean;
  created_at: string;
}

export interface UserPreferencesPayload {
  notify_email: boolean;
  notify_push: boolean;
  language: string;
}

export interface ApiVetEarnings {
  gross_total: number;
  net_commission: number;
  pending_disbursement: number;
  disbursed_total: number;
  daily: { date: string; commission: number; count: number }[];
  history: {
    id: string;
    order_id: string;
    consultation_id: string;
    farmer_name: string;
    amount: number;
    vet_commission: number;
    status: string;
    is_disbursed: boolean;
    paid_at: string | null;
    disbursed_at: string | null;
  }[];
}

export interface VetProfileUpdatePayload {
  full_name?: string;
  phone?: string;
  address?: string;
  bio?: string;
  avatar?: File;
  specialization?: string;
  city?: string;
  experience_years?: number | null;
  fee?: number | null;
}

export const doctorPortalService = {
  async getMe(): Promise<Record<string, unknown> | null> {
    try {
      return await apiFetch<Record<string, unknown>>("/api/users/me/");
    } catch {
      return null;
    }
  },

  async getVerification(): Promise<VetVerificationStatus | null> {
    try {
      return await apiFetch<VetVerificationStatus>("/api/vets/me/verification/");
    } catch {
      return null;
    }
  },

  async submitVerification(formData: FormData): Promise<VetVerificationStatus> {
    return await apiFetch<VetVerificationStatus>("/api/vets/me/verification/", {
      method: "POST",
      body: formData,
    });
  },

  async listConsultations(): Promise<ApiConsultation[]> {
    try {
      const res = await apiFetch<ApiConsultation[] | { results?: ApiConsultation[] }>(
        "/api/consultations/"
      );
      return unwrapList<ApiConsultation>(res);
    } catch {
      return [];
    }
  },

  async getConsultation(id: string): Promise<ApiConsultation | null> {
    try {
      return await apiFetch<ApiConsultation>(`/api/consultations/${id}/`);
    } catch {
      return null;
    }
  },

  async acceptConsultation(id: string): Promise<ApiConsultation> {
    return await apiFetch<ApiConsultation>(`/api/consultations/${id}/accept/`, {
      method: "POST",
    });
  },

  async rejectConsultation(id: string, reason: string): Promise<ApiConsultation> {
    return await apiFetch<ApiConsultation>(`/api/consultations/${id}/reject/`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },

  async completeConsultation(id: string): Promise<ApiConsultation> {
    return await apiFetch<ApiConsultation>(`/api/consultations/${id}/complete/`, {
      method: "POST",
    });
  },

  async listMessages(consultationId: string, after?: string): Promise<ApiChatMessage[]> {
    const query = after ? `?after=${encodeURIComponent(after)}` : "";
    const res = await apiFetch<ApiChatMessage[] | { results?: ApiChatMessage[] }>(
      `/api/consultations/${consultationId}/messages/${query}`
    );
    return unwrapList<ApiChatMessage>(res);
  },

  async sendMessage(consultationId: string, message: string): Promise<ApiChatMessage> {
    return await apiFetch<ApiChatMessage>(`/api/consultations/${consultationId}/messages/`, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  },

  async listNotifications(): Promise<ApiNotification[]> {
    try {
      const res = await apiFetch<ApiNotification[] | { results?: ApiNotification[] }>(
        "/api/notifications/"
      );
      return unwrapList<ApiNotification>(res);
    } catch {
      return [];
    }
  },

  async markAllNotificationsRead(): Promise<void> {
    try {
      await apiFetch("/api/notifications/read-all/", { method: "POST" });
    } catch {
      // Ignore when offline
    }
  },

  async updateProfile(payload: VetProfileUpdatePayload) {
    if (payload.avatar) {
      const fd = new FormData();
      if (payload.full_name !== undefined) fd.append("full_name", payload.full_name);
      if (payload.phone !== undefined) fd.append("phone", payload.phone);
      if (payload.address !== undefined) fd.append("address", payload.address);
      if (payload.bio !== undefined) fd.append("bio", payload.bio);
      if (payload.specialization !== undefined) fd.append("specialization", payload.specialization);
      if (payload.city !== undefined) fd.append("city", payload.city);
      if (payload.experience_years !== undefined && payload.experience_years !== null) {
        fd.append("experience_years", String(payload.experience_years));
      }
      if (payload.fee !== undefined && payload.fee !== null) {
        fd.append("fee", String(payload.fee));
      }
      fd.append("avatar", payload.avatar);
      return await apiFetch("/api/users/me/", { method: "PATCH", body: fd });
    }
    return await apiFetch("/api/users/me/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async changePassword(old_password: string, new_password: string) {
    return await apiFetch("/api/users/me/password/", {
      method: "POST",
      body: JSON.stringify({ old_password, new_password }),
    });
  },

  async getPreferences(): Promise<UserPreferencesPayload | null> {
    try {
      return await apiFetch<UserPreferencesPayload>("/api/users/me/preferences/");
    } catch {
      return null;
    }
  },

  async getEarnings(): Promise<ApiVetEarnings | null> {
    try {
      return await apiFetch<ApiVetEarnings>("/api/vets/me/earnings/");
    } catch {
      return null;
    }
  },

  async updatePreferences(payload: Partial<UserPreferencesPayload>) {
    return await apiFetch<UserPreferencesPayload>("/api/users/me/preferences/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};
