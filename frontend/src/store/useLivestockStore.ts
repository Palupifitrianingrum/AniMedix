import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface LivestockRecord {
  id: string;
  tagId: string;
  name: string;
  breed: string;
  age: string;
  weight: string;
  weightLabel: string;
  history: string;
  noteType: string;
  statusLabel: string;
  statusVariant: "success" | "warning" | "danger";
  category: "sapi" | "kambing" | "domba";
  themeColor: "olive" | "teal" | "amber";
  bgGradient: string;
  iconType: "tag" | "shield" | "milk";
}

interface LivestockState {
  livestock: LivestockRecord[];
  addLivestock: (item: LivestockRecord) => void;
  recordScanForLivestock: (
    animalId: string,
    summaryNote: string,
    riskLevel?: "Rendah" | "Sedang" | "Tinggi"
  ) => void;
}

const DEFAULT_LIVESTOCK: LivestockRecord[] = [
  {
    id: "KMB-001",
    tagId: "ID: KMB-001",
    name: "Si Bimo",
    breed: "Kambing Peranakan Etawa (Jantan)",
    age: "2.5 Tahun",
    weight: "74 Kg",
    weightLabel: "Bobot",
    history:
      "Vaksinasi booster PMK selesai. Gejala mulut berbusa sembuh total pasca diet rumput basah.",
    noteType: "Catatan Medis Terakhir",
    statusLabel: "Sehat",
    statusVariant: "success",
    category: "kambing",
    themeColor: "teal",
    bgGradient: "from-[#d8eae5] to-[#c2dcd5]",
    iconType: "tag",
  },
  {
    id: "SP-002",
    tagId: "ID: SP-002",
    name: "Si Loreng",
    breed: "Sapi Potong Limosin (Jantan)",
    age: "3.2 Tahun",
    weight: "650 Kg",
    weightLabel: "Bobot",
    history:
      "Waktunya suntik vitamin B kompleks dan pemotongan kuku berkala esok hari.",
    noteType: "Tenggat Waktu Medis",
    statusLabel: "Jadwal Vaksin",
    statusVariant: "warning",
    category: "sapi",
    themeColor: "olive",
    bgGradient: "from-[#e4ded0] to-[#d6cbb8]",
    iconType: "shield",
  },
  {
    id: "SP-003",
    tagId: "ID: SP-003",
    name: "Si Manis",
    breed: "Sapi Friesian Holstein (Betina)",
    age: "4 Tahun",
    weight: "22 L/Hari",
    weightLabel: "Produksi",
    history:
      "Hasil tes mastitis subklinis negatif. Kebutuhan kalsium konsentrat stabil.",
    noteType: "Catatan Medis Terakhir",
    statusLabel: "Produksi Baik",
    statusVariant: "success",
    category: "sapi",
    themeColor: "amber",
    bgGradient: "from-[#e7e5d8] to-[#d8d5c2]",
    iconType: "milk",
  },
];

export const useLivestockStore = create<LivestockState>()(
  persist(
    (set) => ({
      livestock: DEFAULT_LIVESTOCK,
      addLivestock: (item) =>
        set((state) => ({
          livestock: [item, ...state.livestock],
        })),
      recordScanForLivestock: (animalId, summaryNote, riskLevel) =>
        set((state) => ({
          livestock: state.livestock.map((item) =>
            item.id === animalId
              ? {
                  ...item,
                  noteType: "Hasil Scan AI Terbaru",
                  history: summaryNote,
                  statusVariant:
                    riskLevel === "Tinggi"
                      ? "danger"
                      : riskLevel === "Sedang"
                      ? "warning"
                      : "success",
                }
              : item
          ),
        })),
    }),
    {
      name: "animedix-livestock-storage",
    }
  )
);

