import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { getAccessToken } from "@/lib/api";
import { scansService, type BackendScanResult } from "@/services/scans";
import { useAuthStore } from "@/store/useAuthStore";
import type { LivestockSpecies } from "@/store/useLivestockStore";

export type RiskLevel = "Rendah" | "Sedang" | "Tinggi";

export interface DiseaseDiagnosis {
  diseaseName: string;
  scientificName: string;
  confidence: number; // Persentase, misal 94.8
  riskLevel: RiskLevel;
  summary: string;
  detectedSymptoms: string[];
  firstAidActions: string[];
  treatmentWarnings: string[];
  recommendedSpecialist: string;
  recommendedSpecialization?: string;
}

export type ScanSource = "camera" | "upload" | "symptoms-only";

export interface ScanAnimalData {
  age?: string;
  weight?: string;
  duration?: string;
  notes?: string;
}

export interface ScanResult {
  id: string;
  createdAt: string;
  imageUrl?: string | null;
  source: ScanSource;
  species?: string;
  symptomsDescription?: string;
  animalData?: ScanAnimalData;
  animalId?: string;
  animalName?: string;
  userId?: string;
  isUnregistered?: boolean;
  diagnosis: DiseaseDiagnosis;
}

// Data pustaka diagnosis AI cerdas (Vision AI Mock Database)
export const DIAGNOSIS_PRESETS: DiseaseDiagnosis[] = [
  {
    diseaseName: "Penyakit Mulut dan Kuku (PMK)",
    scientificName: "Foot-and-Mouth Disease (Aphthovirus)",
    confidence: 96.4,
    riskLevel: "Tinggi",
    summary:
      "Terdeteksi lepuh/erosi karakteristik PMK pada area mukosa bibir dan moncong. Berpotensi menular sangat cepat pada ternak berkuku belah.",
    detectedSymptoms: [
      "Luka lepuh (vesikula) di sekitar bibir dan lidah",
      "Hipersalivasi (air liur berbusa dan menggantung)",
      "Suhu tubuh ternak terindikasi meningkat di atas normal",
      "Penurunan nafsu makan dan kelemahan fisik",
    ],
    firstAidActions: [
      "Isolasi dan karantina ternak segera dari kawanan ternak lainnya.",
      "Semprotkan larutan asam sitrat 0.2% atau antiseptik pada area luka mulut.",
      "Berikan pakan lunak (bubur katul/rumput cincang halus) agar ternak tetap mendapat nutrisi.",
      "Hubungi dokter hewan segera untuk injeksi antibiotik sekunder & antipiretik.",
    ],
    treatmentWarnings: [
      "Jangan memindahkan ternak ke luar kandang sebelum pemeriksaan dokter.",
      "Wajib desinfeksi alas kaki dan pakaian peternak saat keluar dari kandang isolasi.",
    ],
    recommendedSpecialist: "drh. Palupi Fitria, M.Sc (Spesialis Ruminansia Besar)",
  },
  {
    diseaseName: "Infestasi Jamur Kulit (Scabies / Ringworm)",
    scientificName: "Sarcoptic Mange / Trichophyton verrucosum",
    confidence: 91.2,
    riskLevel: "Sedang",
    summary:
      "Terdeteksi kerak tebal melingkar dan alopecia (kebotakan) pada permukaan epidermis kulit luar. Infeksi bersifat lokal namun menular.",
    detectedSymptoms: [
      "Kerak keputihan/abu-abu bersisik pada kulit daun telinga dan leher",
      "Kerontokan bulu melingkar (ringworm patch)",
      "Ternak sering menggesekkan badan ke tiang kandang (rasa gatal)",
    ],
    firstAidActions: [
      "Bersihkan kerak menggunakan air hangat dan sabun antiseptik secara perlahan.",
      "Oleskan salep antijamur/belerang (Sulfur/Ketoconazole) 2 kali sehari.",
      "Pastikan kandang mendapat paparan sinar matahari pagi yang cukup.",
    ],
    treatmentWarnings: [
      "Gunakan sarung tangan saat membersihkan luka karena beberapa jenis jamur bersifat zoonosis ringan ke manusia.",
    ],
    recommendedSpecialist: "drh. Bimo Aryo, Sp.PKH (Dermatologi Veteriner)",
  },
  {
    diseaseName: "Ternak Terindikasi Sehat (Normal)",
    scientificName: "Bovine / Caprine Healthy Condition",
    confidence: 98.7,
    riskLevel: "Rendah",
    summary:
      "Tidak terdeteksi kelainan visual pada jaringan epitel, mata, maupun moncong ternak. Selaput lendir dalam kondisi lembap dan sehat.",
    detectedSymptoms: [
      "Mukosa hidung dan bibir bersih tanpa luka atau leleran abnormal",
      "Kondisi bulu mengkilap dan tidak kusam",
      "Mata jernih dan responsif",
    ],
    firstAidActions: [
      "Pertahankan sanitasi kandang dan sirkulasi udara yang baik.",
      "Lanjutkan jadwal pemberian pakan bernutrisi dan mineral blok.",
      "Lakukan vaksinasi berkala sesuai kalender kesehatan ternak.",
    ],
    treatmentWarnings: [
      "Tetap lakukan pemantauan harian jika terdapat perubahan perilaku makan.",
    ],
    recommendedSpecialist: "drh. Siti Nurhaliza (Kesehatan Preventif)",
  },
];

export interface ScanMeta {
  animalId?: string;
  animalName?: string;
  userId?: string;
  isUnregistered?: boolean;
  species?: string;
  speciesCode?: LivestockSpecies;
  symptomsDescription?: string;
  animalData?: ScanAnimalData;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapBackendScan(row: BackendScanResult): ScanResult {
  const diag = (row.diagnosis ?? {}) as Record<string, unknown>;
  const riskRaw = String(diag.risk_level ?? "Sedang");
  const riskLevel: RiskLevel =
    riskRaw === "Tinggi" || riskRaw === "Rendah" ? riskRaw : "Sedang";
  const careList = [
    ...(Array.isArray(diag.care_hewan) ? diag.care_hewan : []),
    ...(Array.isArray(diag.care_pakan) ? diag.care_pakan : []),
    ...(Array.isArray(diag.care_kandang) ? diag.care_kandang : []),
    ...(Array.isArray(diag.care_lingkungan) ? diag.care_lingkungan : []),
  ]
    .map(String)
    .filter(Boolean);
  const warnings = Array.isArray(diag.treatment_warnings)
    ? diag.treatment_warnings.map(String)
    : [];
  const recSpec = String(diag.recommended_specialization ?? "umum");
  const hm = (row.health_metrics ?? {}) as Record<string, unknown>;

  return {
    id: row.id,
    createdAt: row.scanned_at,
    imageUrl: row.image_url || null,
    source: "upload",
    species: row.species,
    symptomsDescription: row.symptoms_text,
    animalData: {
      age: hm.age ? String(hm.age) : undefined,
      weight: hm.weight ? String(hm.weight) : undefined,
      duration: hm.duration ? String(hm.duration) : undefined,
      notes: hm.notes ? String(hm.notes) : undefined,
    },
    animalId: row.animal?.id,
    animalName: row.animal?.name_or_code,
    diagnosis: {
      diseaseName: String(diag.disease_name ?? "Hasil Analisis AI"),
      scientificName: String(diag.disease_code ?? row.cv?.label ?? "-"),
      confidence: Number(diag.confidence ?? row.cv?.confidence ?? 75),
      riskLevel,
      summary: String(
        diag.summary ??
          "Analisis selesai. Silakan konsultasikan dengan dokter hewan."
      ),
      detectedSymptoms: row.symptoms_text ? [row.symptoms_text] : [],
      firstAidActions:
        careList.length > 0
          ? careList
          : ["Pantau kondisi hewan secara berkala dan jaga kebersihan kandang."],
      treatmentWarnings: warnings,
      recommendedSpecialist:
        recSpec && recSpec !== "umum"
          ? `Dokter Hewan Spesialis ${recSpec}`
          : "Dokter Hewan Umum",
      recommendedSpecialization: recSpec,
    },
  };
}

interface ScanState {
  capturedImage: string | null;
  captureSource: ScanSource;
  isAnalyzing: boolean;
  analysisProgress: number; // 0 - 100
  currentResult: ScanResult | null;
  history: ScanResult[];

  // Actions
  setCapturedImage: (image: string | null, source?: ScanSource) => void;
  fetchHistory: () => Promise<void>;
  analyzeImage: (
    image: string | null,
    source: ScanSource,
    meta?: ScanMeta
  ) => Promise<ScanResult>;
  resetCurrentScan: () => void;
  deleteScanHistory: (id: string) => void;
}

export const useScanStore = create<ScanState>()(
  persist(
    (set) => ({
      capturedImage: null,
      captureSource: "camera",
      isAnalyzing: false,
      analysisProgress: 0,
      currentResult: null,
      history: [],

      setCapturedImage: (image, source = "camera") =>
        set({ capturedImage: image, captureSource: source }),

      fetchHistory: async () => {
        if (!getAccessToken()) return;
        try {
          const rows = await scansService.list();
          if (rows.length === 0) return;
          const mapped = rows.map(mapBackendScan);
          const activeUserId = useAuthStore.getState().user?.id;
          const withUser = mapped.map((item) => ({
            ...item,
            userId: activeUserId,
          }));
          set((state) => {
            const backendIds = new Set(withUser.map((r) => r.id));
            const localOnly = state.history.filter(
              (h) => !backendIds.has(h.id) && !UUID_RE.test(h.id)
            );
            return { history: [...withUser, ...localOnly] };
          });
        } catch {
          // Abaikan jika offline / endpoint belum siap
        }
      },

      analyzeImage: async (image, source, meta) => {
        set({
          capturedImage: image,
          captureSource: source,
          isAnalyzing: true,
          analysisProgress: 15,
        });

        // Coba kirim ke backend /api/scans/ jika sudah login, ada foto, dan speciesCode tersedia
        if (getAccessToken() && image && meta?.speciesCode) {
          try {
            set({ analysisProgress: 40 });
            const blob = await fetch(image).then((r) => r.blob());
            const file = new File([blob], "scan.jpg", {
              type: blob.type || "image/jpeg",
            });
            set({ analysisProgress: 70 });
            const created = await scansService.create({
              image: file,
              species: meta.speciesCode,
              animal:
                meta.animalId && UUID_RE.test(meta.animalId)
                  ? meta.animalId
                  : null,
              animal_name: meta.animalName || undefined,
              symptoms_text:
                meta.symptomsDescription?.trim() || "Pemeriksaan kondisi ternak",
              health_metrics: meta.animalData
                ? (meta.animalData as Record<string, unknown>)
                : undefined,
            });
            set({ analysisProgress: 100 });
            const activeUserId = meta?.userId ?? useAuthStore.getState().user?.id;
            const mapped = {
              ...mapBackendScan(created),
              source,
              isUnregistered: meta?.isUnregistered,
              userId: activeUserId,
            };
            set((state) => ({
              isAnalyzing: false,
              analysisProgress: 0,
              currentResult: mapped,
              history: [mapped, ...state.history],
            }));
            return mapped;
          } catch {
            // Fallback ke simulasi lokal jika ML/LLM belum siap
          }
        }

        // Simulasi tahapan scanning AI progresif (fallback)
        await new Promise((r) => setTimeout(r, 400));
        set({ analysisProgress: 35 });
        await new Promise((r) => setTimeout(r, 500));
        set({ analysisProgress: 70 });
        await new Promise((r) => setTimeout(r, 600));
        set({ analysisProgress: 100 });
        await new Promise((r) => setTimeout(r, 300));

        // Tentukan diagnosis acak atau berbasis preset (default memilih PMK / Scabies untuk demo)
        const chosenPreset =
          DIAGNOSIS_PRESETS[Math.floor(Math.random() * (DIAGNOSIS_PRESETS.length - 1))];

        const activeUserId = meta?.userId ?? useAuthStore.getState().user?.id;

        const newResult: ScanResult = {
          id: `SCN-${Date.now().toString(36).toUpperCase()}`,
          createdAt: new Date().toISOString(),
          imageUrl: image,
          source,
          species: meta?.species,
          symptomsDescription: meta?.symptomsDescription,
          animalData: meta?.animalData,
          animalId: meta?.animalId,
          animalName: meta?.animalName,
          userId: activeUserId,
          isUnregistered: meta?.isUnregistered,
          diagnosis: chosenPreset,
        };

        set((state) => ({
          isAnalyzing: false,
          analysisProgress: 0,
          currentResult: newResult,
          history: [newResult, ...state.history],
        }));

        return newResult;
      },

      resetCurrentScan: () =>
        set({
          capturedImage: null,
          isAnalyzing: false,
          analysisProgress: 0,
          currentResult: null,
        }),

      deleteScanHistory: (id) =>
        set((state) => ({
          history: state.history.filter((item) => item.id !== id),
          currentResult:
            state.currentResult?.id === id ? null : state.currentResult,
        })),
    }),
    {
      name: "animedix_scan_store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        history: state.history,
        currentResult: state.currentResult,
      }),
    }
  )
);
