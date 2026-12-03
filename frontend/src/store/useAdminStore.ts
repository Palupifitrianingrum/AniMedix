import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  AdminData,
  ActivityLog,
  Consultation,
  DEFAULT_SETTINGS,
  LogRole,
  seedAdminData,
  type AppUser,
  type Vet,
  type Scan,
} from "@/lib/admin/seed";
import { adminService } from "@/services/admin";

/*
 * State portal admin. Semua data disimpan di localStorage supaya perubahan
 * terbawa antar halaman. Saat backend siap, ganti update() dengan mutasi
 * TanStack Query ke API.
 */

interface AdminState {
  data: AdminData;
  /** Kata kunci pencarian global di topbar (tidak disimpan). */
  query: string;
  setQuery: (q: string) => void;
  /** Ubah data lewat salinan, opsional sekaligus mencatat log aktivitas admin. */
  update: (fn: (d: AdminData) => void, log?: { jenis: string; teks: string; peran?: LogRole }) => void;
  syncFromBackend: () => Promise<void>;
  resetData: () => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      data: seedAdminData(),
      query: "",
      setQuery: (query) => set({ query }),
      update: (fn, log) =>
        set((s) => {
          const d = structuredClone(s.data);
          fn(d);
          if (log) {
            const entry: ActivityLog = { ts: Date.now(), peran: log.peran ?? "Admin", jenis: log.jenis, teks: log.teks };
            d.logs.unshift(entry);
          }
          return { data: d };
        }),
      syncFromBackend: async () => {
        const [usersRes, vetsRes, trxRes, logsRes, scansRes, settingsRes] =
          await Promise.allSettled([
            adminService.listUsers(),
            adminService.listVets(),
            adminService.listTransactions(),
            adminService.listLogs(),
            adminService.listScans(),
            adminService.getSettings(),
          ]);

        set((s) => {
          const d = structuredClone(s.data);

          if (usersRes.status === "fulfilled" && usersRes.value.length > 0) {
            d.users = usersRes.value.map(
              (u): AppUser => ({
                id: u.id,
                nama: u.full_name || u.username,
                peran: u.role === "dokter" ? "Dokter hewan" : "Peternak",
                kontak: u.phone || u.email,
                wilayah: "-",
                ternak: 0,
                status: u.is_active ? "Aktif" : "Ditangguhkan",
                gabung: new Date(u.created_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }),
              })
            );
          }

          if (vetsRes.status === "fulfilled" && vetsRes.value.length > 0) {
            const statusMap: Record<string, Vet["status"]> = {
              pending: "menunggu",
              revision: "revisi",
              verified: "disetujui",
              rejected: "ditolak",
            };
            d.vets = vetsRes.value.map(
              (v): Vet => ({
                id: v.id,
                nama: v.full_name,
                str: v.str_number || "-",
                sip: v.sip_number || "-",
                kota: v.city || "-",
                tgl: v.submitted_at
                  ? new Date(v.submitted_at).toLocaleDateString("id-ID")
                  : "-",
                status: statusMap[v.verification_status] ?? "menunggu",
                spesialis: v.specialization || "Dokter Hewan",
                pengalaman: `${v.experience_years || 0} tahun`,
                hp: v.email || "-",
              })
            );
          }

          if (trxRes.status === "fulfilled" && trxRes.value.length > 0) {
            const statusMap: Record<string, Consultation["status"]> = {
              paid: "Lunas",
              pending: "Menunggu",
              expired: "Kedaluwarsa",
              refunded: "Dikembalikan",
            };
            d.konsultasi = trxRes.value.map(
              (t): Consultation => ({
                id: t.id,
                tgl: new Date(t.created_at).toLocaleDateString("id-ID"),
                peternak: t.order_id,
                dokter: "Dokter Hewan",
                topik: "Konsultasi Online",
                durasi: d.settings.durasi,
                tarif: Number(t.amount) || d.settings.tarif,
                status: statusMap[t.status] ?? "Menunggu",
                cair: t.is_disbursed,
              })
            );
          }

          if (logsRes.status === "fulfilled" && logsRes.value.length > 0) {
            d.logs = logsRes.value.map((l) => ({
              ts: new Date(l.created_at).getTime(),
              peran:
                l.role === "dokter"
                  ? "Dokter hewan"
                  : l.role === "peternak"
                  ? "Peternak"
                  : "Admin",
              jenis: l.activity_type,
              teks: l.description,
            }));
          }

          if (scansRes.status === "fulfilled" && scansRes.value.length > 0) {
            d.scans = scansRes.value.map(
              (sc): Scan => ({
                id: sc.id,
                ternak: sc.species || "Ternak",
                pemilik: "-",
                wilayah: sc.region || "-",
                deteksi: sc.severity_level || "-",
                yakin: sc.confidence ?? 0,
                risiko:
                  sc.severity_level === "Tinggi"
                    ? "Tinggi"
                    : sc.severity_level === "Sedang"
                    ? "Sedang"
                    : "Rendah",
                status:
                  sc.review_status === "Ditinjau" || sc.review_status === "Diteruskan"
                    ? sc.review_status
                    : "Baru",
                saran: sc.admin_advice || "",
                ts: new Date(sc.created_at).getTime(),
              })
            );
          }

          if (settingsRes.status === "fulfilled") {
            const st = settingsRes.value;
            d.settings = {
              ...d.settings,
              tarif: Number(st.tarif),
              durasi: st.session_minutes,
              komisi: st.vet_commission_percent,
              aiMin: st.ai_min_confidence,
              aiFlag: st.ai_flag_low_confidence,
              aiWabah: st.ai_region_alert_threshold,
            };
          }

          return { data: d };
        });
      },
      resetData: () => set({ data: seedAdminData() }),
    }),
    {
      name: "animedix-admin-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ data: s.data }),
      merge: (persisted, current) => {
        const p = (persisted as { data?: AdminData } | undefined)?.data;
        if (!p?.vets || !p?.scans) return current;
        return {
          ...current,
          data: {
            ...p,
            settings: {
              ...DEFAULT_SETTINGS,
              ...p.settings,
              notif: { ...DEFAULT_SETTINGS.notif, ...p.settings?.notif },
              profil: { ...DEFAULT_SETTINGS.profil, ...p.settings?.profil },
            },
          },
        };
      },
    }
  )
);

/* ---------- Turunan data (dipakai banyak halaman) ---------- */

export const adminName = (d: AdminData) => d.settings.profil.nama;

export const komisiOf = (k: Consultation, d: AdminData) => (k.tarif * d.settings.komisi) / 100;

/** Pencocokan teks untuk pencarian global. */
export const matches = (q: string, ...values: (string | number)[]) =>
  !q || values.join(" ").toLowerCase().includes(q.trim().toLowerCase());

export interface RegionAlert {
  deteksi: string;
  wilayah: string;
  n: number;
}

/** Kasus risiko tinggi sejenis yang berkumpul di satu wilayah. */
export function regionAlerts(d: AdminData): RegionAlert[] {
  const g: Record<string, RegionAlert> = {};
  d.scans
    .filter((s) => s.risiko === "Tinggi")
    .forEach((s) => {
      const k = s.deteksi + "|" + s.wilayah;
      (g[k] ??= { deteksi: s.deteksi, wilayah: s.wilayah, n: 0 }).n++;
    });
  return Object.values(g)
    .filter((a) => a.n >= d.settings.aiWabah)
    .sort((a, b) => b.n - a.n);
}
