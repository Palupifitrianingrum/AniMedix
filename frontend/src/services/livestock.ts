import { apiFetch, unwrapList } from "@/lib/api";
import type {
  LivestockRecord,
  LivestockSpecies,
} from "@/store/useLivestockStore";

export interface BackendAnimal {
  id: string;
  tag_id: string;
  name_or_code: string;
  species: string;
  breed: string;
  age_group: string;
  weight?: string;
  history: string;
  photo: string | null;
  latest_status?: string | null;
  created_at: string;
}

export interface BackendMedicalRecord {
  id: string;
  title?: string;
  disease_name?: string;
  notes: string;
  status: string;
  recorded_at: string;
  source?: "scan" | "consultation" | "manual";
}

export function normalizeSpecies(raw: string): LivestockSpecies {
  const s = raw.toLowerCase();
  if (s === "sapi" || s === "kerbau" || s === "sapi/kerbau" || s === "sapi_kerbau") {
    return "sapi_kerbau";
  }
  if (s === "kambing" || s === "domba" || s === "kambing/domba" || s === "kambing_domba") {
    return "kambing_domba";
  }
  if (s === "ayam") return "ayam";
  if (s === "babi") return "babi";
  if (s === "ikan" || s === "ikan_tambak" || s === "ikan tambak") return "ikan_tambak";
  if (s === "udang" || s === "udang_tambak" || s === "udang tambak") return "udang_tambak";
  return "sapi_kerbau";
}

export function mapBackendAnimal(a: BackendAnimal): LivestockRecord {
  const category = normalizeSpecies(a.species);
  const isLarge = category === "sapi_kerbau" || category === "babi";
  const statusMap: Record<
    string,
    { label: string; variant: LivestockRecord["statusVariant"] }
  > = {
    aktif: { label: "Aktif", variant: "danger" },
    dalam_perawatan: { label: "Dalam Perawatan", variant: "warning" },
    sembuh: { label: "Sehat", variant: "success" },
  };
  const st =
    (a.latest_status ? statusMap[a.latest_status] : undefined) ?? {
      label: "Sehat",
      variant: "success" as const,
    };
  return {
    id: a.id,
    tagId: a.tag_id ? `ID: ${a.tag_id}` : `ID: ${a.id.slice(0, 8).toUpperCase()}`,
    name: a.name_or_code,
    breed: a.breed || a.species,
    age: a.age_group || "-",
    weight: a.weight || "-",
    weightLabel: "Bobot",
    history: a.history || "Belum ada catatan medis.",
    noteType: "Catatan Medis Terakhir",
    statusLabel: st.label,
    statusVariant: st.variant,
    category,
    themeColor: isLarge ? "olive" : "teal",
    bgGradient: isLarge
      ? "from-[#e4ded0] to-[#d6cbb8]"
      : "from-[#d8eae5] to-[#c2dcd5]",
    iconType: isLarge ? "shield" : "tag",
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
    species: LivestockSpecies;
    breed?: string;
    age_group?: string;
    weight?: string;
    history?: string;
  }): Promise<LivestockRecord> {
    const created = await apiFetch<BackendAnimal>("/api/animals/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return mapBackendAnimal(created);
  },

  async update(
    id: string,
    payload: {
      tag_id?: string;
      name_or_code?: string;
      species?: LivestockSpecies;
      breed?: string;
      age_group?: string;
      weight?: string;
      history?: string;
    }
  ): Promise<LivestockRecord> {
    const updated = await apiFetch<BackendAnimal>(`/api/animals/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return mapBackendAnimal(updated);
  },

  async updatePhoto(id: string, file: File): Promise<LivestockRecord> {
    const form = new FormData();
    form.append("photo", file);
    const updated = await apiFetch<BackendAnimal>(`/api/animals/${id}/`, {
      method: "PATCH",
      body: form,
    });
    return mapBackendAnimal(updated);
  },

  async remove(id: string): Promise<void> {
    await apiFetch(`/api/animals/${id}/`, { method: "DELETE" });
  },

  async getMedicalRecords(id: string): Promise<BackendMedicalRecord[]> {
    const data = await apiFetch<
      BackendMedicalRecord[] | { results: BackendMedicalRecord[] }
    >(`/api/animals/${id}/medical-records/`);
    return unwrapList(data);
  },
};
