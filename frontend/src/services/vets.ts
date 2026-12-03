import { apiFetch, unwrapList } from "@/lib/api";
import type { Doctor } from "@/data/doctors";

export interface BackendVet {
  id: string;
  full_name: string;
  specialization: string;
  city: string;
  experience_years: number;
  fee: number;
  clinic: string | null;
  rating: number;
  consultation_count: number;
}

export function mapBackendVet(v: BackendVet): Doctor {
  return {
    id: v.id,
    name: v.full_name,
    specialization: v.specialization || "Dokter Hewan Umum",
    animals: ["Sapi", "Kambing", "Domba"],
    bodyParts: ["Kulit", "Mulut & Kuku", "Pencernaan"],
    rating: v.rating || 4.8,
    experienceYears: v.experience_years || 1,
    consultationCount: v.consultation_count || 0,
    fee: v.fee || 35000,
    isOnline: true,
  };
}

export const vetsService = {
  async list(params?: { specialization?: string; city?: string }): Promise<Doctor[]> {
    const qs = new URLSearchParams();
    if (params?.specialization) qs.set("specialization", params.specialization);
    if (params?.city) qs.set("city", params.city);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiFetch<BackendVet[] | { results: BackendVet[] }>(
      `/api/vets/${query}`,
      { skipAuth: true }
    );
    return unwrapList(data).map(mapBackendVet);
  },
};
