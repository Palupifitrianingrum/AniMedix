import { apiFetch, unwrapList } from "@/lib/api";

export interface BackendPayment {
  id: string;
  order_id: string;
  amount: number;
  vet_commission: number;
  status: "pending" | "paid" | "expired" | "refunded";
  qris_url: string;
  expires_at: string;
  paid_at: string | null;
}

export interface BackendAnimalBrief {
  id: string;
  tag_id: string;
  species: string;
  name_or_code: string;
  breed: string;
  age_group: string;
  history: string;
}

export interface BackendConsultation {
  id: string;
  user: string;
  user_name: string;
  vet: string;
  vet_name: string;
  animal: string | null;
  animal_detail?: BackendAnimalBrief | null;
  scan?: string | null;
  notes: string;
  status: "menunggu" | "berlangsung" | "selesai" | "ditolak";
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  payment: BackendPayment | null;
}

export interface BackendChatMessage {
  id: string;
  sender: string;
  sender_name: string;
  message: string;
  created_at: string;
}

export const consultationsService = {
  async list(): Promise<BackendConsultation[]> {
    const data = await apiFetch<
      BackendConsultation[] | { results: BackendConsultation[] }
    >("/api/consultations/");
    return unwrapList(data);
  },

  async create(payload: {
    vet: string;
    animal?: string | null;
    scan?: string | null;
    notes?: string;
  }): Promise<BackendConsultation> {
    return apiFetch<BackendConsultation>("/api/consultations/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async pay(consultationId: string): Promise<BackendPayment> {
    return apiFetch<BackendPayment>(`/api/consultations/${consultationId}/pay/`, {
      method: "POST",
    });
  },

  async listMessages(consultationId: string, after?: string): Promise<BackendChatMessage[]> {
    const query = after ? `?after=${encodeURIComponent(after)}` : "";
    const data = await apiFetch<
      BackendChatMessage[] | { results: BackendChatMessage[] }
    >(`/api/consultations/${consultationId}/messages/${query}`);
    return unwrapList(data);
  },

  async sendMessage(consultationId: string, message: string): Promise<BackendChatMessage> {
    return apiFetch<BackendChatMessage>(
      `/api/consultations/${consultationId}/messages/`,
      {
        method: "POST",
        body: JSON.stringify({ message }),
      }
    );
  },

  async complete(consultationId: string): Promise<BackendConsultation> {
    return apiFetch<BackendConsultation>(
      `/api/consultations/${consultationId}/complete/`,
      { method: "POST" }
    );
  },

  async getById(consultationId: string): Promise<BackendConsultation> {
    return apiFetch<BackendConsultation>(`/api/consultations/${consultationId}/`);
  },

  async review(
    consultationId: string,
    payload: { rating: number; comment?: string }
  ): Promise<unknown> {
    return apiFetch(`/api/consultations/${consultationId}/review/`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

