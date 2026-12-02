import { apiFetch, unwrapList } from "@/lib/api";
import type { LivestockRecord } from "@/store/useLivestockStore";

export interface BackendAnimal {
  id: string;
  tag_id: string;
  name_or_code: string;
  species: "sapi" | "kambing" | "domba";
  breed: string;
  age_group: string;
  history: string;
  photo: string | null;
  created_at: string;
}

export function mapBackendAnimal(a: BackendAnimal): LivestockRecord {
  const isSapi = a.species === "sapi";
  return {
    id: a.id,
    tagId: a.tag_id ? `ID: ${a.tag_id}` : `ID: ${a.id.slice(0, 8).toUpperCase()}`,
    name: a.name_or_code,
    breed: a.breed || a.species,
    age: a.age_group || "-",
    weight: "-",
    weightLabel: "Bobot",
    history: a.history || "Belum ada catatan medis.",
    noteType: "Catatan Medis Terakhir",
    statusLabel: "Sehat",
    statusVariant: "success",
    category: a.species,
    themeColor: isSapi ? "olive" : "teal",
    bgGradient: isSapi
      ? "from-[#e4ded0] to-[#d6cbb8]"
      : "from-[#d8eae5] to-[#c2dcd5]",
    iconType: isSapi ? "shield" : "tag",
    photoUrl: a.photo || undefined,
  };
}

export const livestockService = {
  async list(params?: { species?: string; search?: string }): Promise<LivestockRecord[]> {
    const qs = new URLSearchParams();
    if (params?.species) qs.set("species", params.species);
    if (params?.search) qs.set("search", params.search);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiFetch<BackendAnimal[] | { results: BackendAnimal[] }>(
      `/api/animals/${query}`
    );
    return unwrapList(data).map(mapBackendAnimal);
  },

  async create(payload: {
    tag_id?: string;
    name_or_code: string;
    species: "sapi" | "kambing" | "domba";
    breed?: string;
    age_group?: string;
    history?: string;
  }): Promise<LivestockRecord> {
    const created = await apiFetch<BackendAnimal>("/api/animals/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return mapBackendAnimal(created);
  },

  async remove(id: string): Promise<void> {
    await apiFetch(`/api/animals/${id}/`, { method: "DELETE" });
  },
};

