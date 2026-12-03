import { API_BASE_URL, apiFetch, getAccessToken, unwrapList } from "@/lib/api";

export interface BackendAdminStats {
  users_total: number;
  users_by_role: Record<string, number>;
  vets_pending: number;
  animals_total: number;
  scans_total: number;
  scans_needs_review: number;
  consultations_by_status: Record<string, number>;
  revenue_paid: number;
  commission_pending_disburse: number;
  daily_trend?: {
    scans_7d?: Record<string, number>;
    consultations_7d?: Record<string, number>;
  };
}

export interface BackendAdminUser {
  id: string;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  role: "peternak" | "dokter" | "admin";
  is_active?: boolean;
  email_verified?: boolean;
  animals_count?: number;
  created_at: string;
}

export interface BackendAdminVet {
  id: string;
  user_id?: string;
  full_name: string;
  email?: string;
  str_number: string;
  sip_number: string;
  city: string;
  specialization: string;
  experience_years: number;
  verification_status: "pending" | "verified" | "revision" | "rejected";
  submitted_at: string | null;
}

export interface BackendAdminTransaction {
  id: string;
  order_id: string;
  farmer_name?: string;
  vet_name?: string;
  notes?: string;
  amount: number;
  vet_commission: number;
  status: string;
  is_disbursed: boolean;
  disbursed_at: string | null;
  created_at: string;
}

export interface BackendAdminLog {
  id: string;
  actor_name?: string;
  role: string;
  activity_type: string;
  description: string;
  created_at: string;
}

export interface BackendAdminScan {
  id: string;
  species?: string;
  owner_name?: string;
  disease_name?: string | null;
  region?: string;
  severity_level?: string;
  confidence?: number;
  review_status: string;
  needs_review: boolean;
  admin_advice: string;
  scanned_at?: string;
  created_at: string;
}

export interface BackendAppSettings {
  tarif: number;
  session_minutes: number;
  payment_minutes: number;
  vet_commission_percent: number;
  ai_min_confidence: number;
  ai_flag_low_confidence: boolean;
  ai_region_alert_threshold: number;
}

export interface BackendAdminAlert {
  region: string;
  disease: string;
  case_count: number;
}

export interface AdminClinicPayload {
  name: string;
  address: string;
  province: string;
  regency: string;
  district: string;
  phone: string;
  operating_hours: string;
  services: string;
  rating?: number;
}

export interface AdminEducationPayload {
  title: string;
  slug: string;
  summary: string;
  category: string;
  content: string;
  read_minutes: number;
  featured: boolean;
  tags: string[];
  published_at?: string | null;
}

export const adminService = {
  getStats: () => apiFetch<BackendAdminStats>("/api/admin/stats/"),
  listLogs: async () =>
    unwrapList(
      await apiFetch<BackendAdminLog[] | { results: BackendAdminLog[] }>(
        "/api/admin/logs/"
      )
    ),
  listUsers: async () =>
    unwrapList(
      await apiFetch<BackendAdminUser[] | { results: BackendAdminUser[] }>(
        "/api/admin/users/"
      )
    ),
  suspendUser: (id: string) =>
    apiFetch(`/api/admin/users/${id}/suspend/`, { method: "POST" }),
  activateUser: (id: string) =>
    apiFetch(`/api/admin/users/${id}/activate/`, { method: "POST" }),
  listVets: async (status?: string) =>
    unwrapList(
      await apiFetch<BackendAdminVet[] | { results: BackendAdminVet[] }>(
        `/api/admin/vets/${status ? `?status=${status}` : ""}`
      )
    ),
  verifyVet: (id: string) =>
    apiFetch(`/api/admin/vets/${id}/verify/`, { method: "POST" }),
  requestVetRevision: (id: string, note: string) =>
    apiFetch(`/api/admin/vets/${id}/request-revision/`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
  rejectVet: (id: string, reason: string) =>
    apiFetch(`/api/admin/vets/${id}/reject/`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  listTransactions: async () =>
    unwrapList(
      await apiFetch<
        BackendAdminTransaction[] | { results: BackendAdminTransaction[] }
      >("/api/admin/transactions/")
    ),
  disbursePayment: (paymentId: string) =>
    apiFetch(`/api/payments/${paymentId}/disburse/`, { method: "POST" }),
  getSettings: () => apiFetch<BackendAppSettings>("/api/admin/settings/"),
  updateSettings: (payload: Partial<BackendAppSettings>) =>
    apiFetch<BackendAppSettings>("/api/admin/settings/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listScans: async () =>
    unwrapList(
      await apiFetch<BackendAdminScan[] | { results: BackendAdminScan[] }>(
        "/api/admin/scans/"
      )
    ),
  updateScan: (
    id: string,
    payload: { review_status?: string; admin_advice?: string }
  ) =>
    apiFetch(`/api/admin/scans/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listAlerts: async () =>
    unwrapList(
      await apiFetch<BackendAdminAlert[] | { results: BackendAdminAlert[] }>(
        "/api/admin/alerts/"
      )
    ),
  notifyRegionAlert: (region: string, disease_name: string) =>
    apiFetch<{ sent_count?: number }>("/api/admin/alerts/notify/", {
      method: "POST",
      body: JSON.stringify({ region, disease_name }),
    }),
  async fetchVetDocumentBlob(
    vetId: string,
    kind: "str" | "sip" | "diploma"
  ): Promise<Blob> {
    const token = getAccessToken();
    const res = await fetch(
      `${API_BASE_URL}/api/admin/vets/${vetId}/documents/${kind}/`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      throw new Error("Berkas belum diunggah atau gagal diunduh.");
    }
    return await res.blob();
  },
  listRawClinics: async () =>
    unwrapList(
      await apiFetch<Array<AdminClinicPayload & { id: string }> | { results: Array<AdminClinicPayload & { id: string }> }>(
        "/api/clinics/"
      )
    ),
  createClinic: (payload: AdminClinicPayload) =>
    apiFetch("/api/clinics/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateClinic: (id: string, payload: Partial<AdminClinicPayload>) =>
    apiFetch(`/api/clinics/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteClinic: (id: string) =>
    apiFetch(`/api/clinics/${id}/`, { method: "DELETE" }),
  listRawArticles: async () =>
    unwrapList(
      await apiFetch<Array<AdminEducationPayload & { id: string }> | { results: Array<AdminEducationPayload & { id: string }> }>(
        "/api/education/"
      )
    ),
  createArticle: (payload: AdminEducationPayload) =>
    apiFetch("/api/education/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateArticle: (slugOrId: string, payload: Partial<AdminEducationPayload>) =>
    apiFetch(`/api/education/${slugOrId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteArticle: (slugOrId: string) =>
    apiFetch(`/api/education/${slugOrId}/`, { method: "DELETE" }),
};

