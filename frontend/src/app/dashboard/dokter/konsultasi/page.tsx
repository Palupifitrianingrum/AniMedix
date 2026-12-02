"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { ApiAnimalBrief, ApiConsultation } from "@/services/doctorPortal";
import { cn } from "@/lib/utils";

type TabStatus = "semua" | ApiConsultation["status"];

const TABS: Array<{ id: TabStatus; label: string }> = [
  { id: "semua", label: "Semua" },
  { id: "menunggu", label: "Menunggu" },
  { id: "berlangsung", label: "Berlangsung" },
  { id: "selesai", label: "Selesai" },
  { id: "ditolak", label: "Ditolak" },
];

function paymentBadge(status?: string) {
  switch (status) {
    case "paid":
      return "bg-[#eff5ea] text-olive-dark";
    case "pending":
      return "bg-[#fef3e2] text-[#b54708]";
    case "refunded":
      return "bg-[#eef7f8] text-teal-dark";
    case "expired":
      return "bg-slate-100 text-slate-500";
    default:
      return "bg-slate-100 text-slate-500";
  }
}

function getAnimalLabel(c: ApiConsultation): string {
  const detail: ApiAnimalBrief | null | undefined =
    c.animal_detail ?? (typeof c.animal === "object" ? c.animal : null);
  if (!detail) return "Tidak terikat ternak";
  return `${detail.name_or_code || "Ternak"} (${detail.species || "-"})`;
}

function formatIdr(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function DoctorConsultationsListPage() {
  const { consultations, globalQuery, refreshConsultations } = useDoctorPortalStore();
  const [tab, setTab] = React.useState<TabStatus>("semua");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    void refreshConsultations();
  }, [refreshConsultations]);

  const query = (search || globalQuery).trim().toLowerCase();

  const filtered = consultations.filter((c) => {
    const matchTab = tab === "semua" || c.status === tab;
    const animalText = getAnimalLabel(c).toLowerCase();
    const matchQuery =
      !query ||
      c.user_name.toLowerCase().includes(query) ||
      animalText.includes(query) ||
      c.id.toLowerCase().includes(query);
    return matchTab && matchQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
            Manajemen Konsultasi
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-[28px]">
            Daftar Konsultasi
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer",
                tab === t.id
                  ? "bg-teal-dark text-white"
                  : "border border-border-hairline bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border-hairline bg-white p-5">
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-border-hairline bg-[#f8fafc] px-3.5">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan nama peternak atau hewan..."
            className="h-10 w-full bg-transparent text-sm outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-hairline text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-3 font-bold">Peternak</th>
                <th className="pb-3 font-bold">Hewan</th>
                <th className="pb-3 font-bold">Tanggal</th>
                <th className="pb-3 font-bold">Status Konsultasi</th>
                <th className="pb-3 font-bold">Pembayaran</th>
                <th className="pb-3 text-right font-bold">Komisi</th>
                <th className="pb-3 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada konsultasi pada filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#f8fafc]">
                    <td className="py-3.5 pr-3">
                      <p className="font-bold text-foreground">{c.user_name}</p>
                      <p className="font-mono text-[10px] text-slate-400">{c.id.slice(0, 8)}</p>
                    </td>
                    <td className="py-3.5 pr-3 text-slate-700">{getAnimalLabel(c)}</td>
                    <td className="py-3.5 pr-3 font-mono text-[11px] text-slate-500">
                      {new Date(c.created_at).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase",
                          paymentBadge(c.payment?.status)
                        )}
                      >
                        {c.payment?.status || "unknown"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 text-right font-mono font-bold tabular-nums text-teal-dark">
                      {formatIdr(Number(c.payment?.vet_commission || 0))}
                    </td>
                    <td className="py-3.5 text-right">
                      <Link
                        href={`/dashboard/dokter/konsultasi/${c.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-dark px-3 py-1.5 text-[11px] font-bold text-white hover:bg-teal-primary"
                      >
                        Buka Ruang
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
