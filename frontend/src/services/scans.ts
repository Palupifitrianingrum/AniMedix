import { apiFetch, unwrapList } from "@/lib/api";
import type { LivestockSpecies } from "@/store/useLivestockStore";

export interface BackendScanAnimal {
  id: string;
  tag_id: string;
  name_or_code: string;
  created: boolean;
}

export interface BackendScanCV {
  available: boolean;
  label: string | null;
  confidence: number | null;
  probs: Record<string, number>;
}

export interface BackendScanResult {
  id: string;
  status: string;
  scanned_at: string;
  image_url: string;
  species: LivestockSpecies;
  animal: BackendScanAnimal;
  symptoms_text: string;
  health_metrics: Record<string, unknown>;
  needs_review: boolean;
  cv: BackendScanCV;
  diagnosis: Record<string, unknown>;
  ai_status: string;
  disclaimer: string;
}

export const scansService = {
  async list(): Promise<BackendScanResult[]> {
    const data = await apiFetch<
      BackendScanResult[] | { results: BackendScanResult[] }
    >("/api/scans/");
    return unwrapList(data);
  },

  async getById(scanId: string): Promise<BackendScanResult> {
    return apiFetch<BackendScanResult>(`/api/scans/${scanId}/`);
  },

  async create(payload: {
    image: File;
    species: LivestockSpecies;
    animal?: string | null;
    animal_name?: string;
    symptoms_text: string;
    health_metrics?: Record<string, unknown>;
    region?: string;
  }): Promise<BackendScanResult> {
    const fd = new FormData();
    fd.append("image", payload.image);
    fd.append("species", payload.species);
    if (payload.animal) fd.append("animal", payload.animal);
    if (payload.animal_name) fd.append("animal_name", payload.animal_name);
    fd.append("symptoms_text", payload.symptoms_text);
    if (payload.health_metrics) {
      fd.append("health_metrics", JSON.stringify(payload.health_metrics));
    }
    if (payload.region) fd.append("region", payload.region);

    return apiFetch<BackendScanResult>("/api/scans/", {
      method: "POST",
      body: fd,
    });
  },
};

