import { apiFetch, unwrapList } from "@/lib/api";
import type { Clinic } from "@/data/clinics";

interface BackendClinic {
  id: string;
  name: string;
  address: string;
  province: string;
  regency: string;
  district: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  operating_hours: string;
  services: string;
  schedule: [string, string][] | Record<string, string>;
  rating: number | string;
  distance_km: number | null;
}

export function mapBackendClinic(c: BackendClinic): Clinic {
  const weeklySchedule: [string, string][] = Array.isArray(c.schedule)
    ? c.schedule
    : c.schedule && typeof c.schedule === "object"
    ? Object.entries(c.schedule)
    : [["Senin - Sabtu", c.operating_hours || "08:00 - 17:00"]];

  return {
    id: c.id,
    name: c.name,
    address: c.address,
    province: c.province || "-",
    regency: c.regency || "-",
    district: c.district || "-",
    isOpen: true,
    distanceKm: c.distance_km ?? 0,
    rating: Number(c.rating) || 4.8,
    reviewCount: 0,
    openSchedule: c.operating_hours || "08:00 - 17:00",
    services: c.services || "Pemeriksaan Umum Ternak",
    vet: {
      name: "Tim Dokter Klinik",
      specialization: "Kesehatan Hewan Ternak",
      schedule: c.operating_hours || "08:00 - 17:00",
    },
    weeklySchedule,
  };
}

export const clinicsService = {
  async list(params?: {
    province?: string;
    regency?: string;
    district?: string;
    lat?: number;
    lng?: number;
    radius_km?: number;
  }): Promise<Clinic[]> {
    const qs = new URLSearchParams();
    if (params?.province) qs.set("province", params.province);
    if (params?.regency) qs.set("regency", params.regency);
    if (params?.district) qs.set("district", params.district);
    if (params?.lat !== undefined && params?.lng !== undefined) {
      qs.set("lat", String(params.lat));
      qs.set("lng", String(params.lng));
    }
    if (params?.radius_km !== undefined) {
      qs.set("radius_km", String(params.radius_km));
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiFetch<BackendClinic[] | { results: BackendClinic[] }>(
      `/api/clinics/${query}`,
      { skipAuth: true }
    );
    return unwrapList(data).map(mapBackendClinic);
  },

  async getById(id: string): Promise<Clinic> {
    const data = await apiFetch<BackendClinic>(`/api/clinics/${id}/`, {
      skipAuth: true,
    });
    return mapBackendClinic(data);
  },
};
