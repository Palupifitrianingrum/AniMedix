"use client";

import React from "react";
import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Wallet } from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { cn } from "@/lib/utils";

function formatIdr(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function DoctorEarningsPage() {
  const { consultations, earnings, refreshConsultations, refreshEarnings } =
    useDoctorPortalStore();
  const [disburseFilter, setDisburseFilter] = React.useState<"semua" | "sudah" | "belum">("semua");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");

  React.useEffect(() => {
    void refreshConsultations();
    void refreshEarnings();
  }, [refreshConsultations, refreshEarnings]);

  const paidCompleted = consultations.filter(
    (c) => c.payment && (c.status === "selesai" || c.payment.status === "paid")
  );

  const totalCommission =
    earnings?.net_commission ??
    paidCompleted
      .filter((c) => c.payment?.status === "paid")
      .reduce((acc, c) => acc + Number(c.payment?.vet_commission || 0), 0);

  const disbursedTotal =
    earnings?.disbursed_total ??
    paidCompleted
      .filter((c) => c.payment?.status === "paid" && c.payment?.is_disbursed)
      .reduce((acc, c) => acc + Number(c.payment?.vet_commission || 0), 0);

  const undisbursedTotal =
    earnings?.pending_disbursement ??
    paidCompleted
      .filter((c) => c.payment?.status === "paid" && !c.payment?.is_disbursed)
      .reduce((acc, c) => acc + Number(c.payment?.vet_commission || 0), 0);

  const rows = paidCompleted.filter((c) => {
    if (disburseFilter === "sudah" && !c.payment?.is_disbursed) return false;
    if (disburseFilter === "belum" && c.payment?.is_disbursed) return false;

    const itemDate = (c.ended_at || c.created_at).slice(0, 10);
    if (dateFrom && itemDate < dateFrom) return false;
    if (dateTo && itemDate > dateTo) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
          Komisi & Pencairan
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-[28px]">
          Pendapatan Dokter
        </h1>
      </div>

      {/* 3 Kartu Ringkasan */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-teal-dark p-5 text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#9dd8d3]">
              Total Komisi
            </span>
            <Wallet className="h-5 w-5 text-[#77e0e4]" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold tabular-nums">
            {formatIdr(totalCommission)}
          </p>
          <p className="mt-1 text-xs text-[#b8d6d3]">
            Akumulasi komisi dari pembayaran lunas
          </p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Sudah Cair
            </span>
            <CheckCircle2 className="h-5 w-5 text-olive-dark" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold tabular-nums text-foreground">
            {formatIdr(disbursedTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Telah dicairkan oleh admin</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Belum Cair
            </span>
            <Banknote className="h-5 w-5 text-[#b54708]" />
          </div>
          <p className="mt-3 font-display text-3xl font-bold tabular-nums text-[#b54708]">
            {formatIdr(undisbursedTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Menunggu proses pencairan</p>
        </div>
      </section>

      {/* Filter & Tabel */}
      <section className="rounded-2xl border border-border-hairline bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "semua", label: "Semua Status" },
                { id: "sudah", label: "Sudah Cair" },
                { id: "belum", label: "Belum Cair" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDisburseFilter(f.id)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer",
                  disburseFilter === f.id
                    ? "bg-teal-dark text-white"
                    : "border border-border-hairline bg-white text-slate-600"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 rounded-xl border border-border-hairline bg-[#f8fafc] px-3 outline-none"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 rounded-xl border border-border-hairline bg-[#f8fafc] px-3 outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-hairline text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-3 font-bold">Tanggal</th>
                <th className="pb-3 font-bold">Konsultasi</th>
                <th className="pb-3 text-right font-bold">Tarif Bruto</th>
                <th className="pb-3 text-right font-bold">Komisi Dokter</th>
                <th className="pb-3 font-bold">Status Payment</th>
                <th className="pb-3 font-bold">Status Pencairan</th>
                <th className="pb-3 font-bold">Tanggal Cair</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Belum ada transaksi pendapatan pada rentang ini.
                  </td>
                </tr>
              ) : (
                rows.map((c) => (
                  <tr key={c.id} className="hover:bg-[#f8fafc]">
                    <td className="py-3.5 pr-3 font-mono text-[11px] text-slate-600">
                      {new Date(c.ended_at || c.created_at).toLocaleDateString("id-ID")}
                    </td>
                    <td className="py-3.5 pr-3">
                      <Link
                        href={`/dashboard/dokter/konsultasi/${c.id}`}
                        className="font-bold text-teal-dark hover:underline"
                      >
                        {c.user_name}
                      </Link>
                      <p className="font-mono text-[10px] text-slate-400">
                        {c.payment?.order_id}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                      {formatIdr(Number(c.payment?.amount || 0))}
                    </td>
                    <td className="py-3.5 pr-3 text-right font-mono font-bold tabular-nums text-teal-dark">
                      {formatIdr(Number(c.payment?.vet_commission || 0))}
                    </td>
                    <td className="py-3.5 pr-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {c.payment?.status}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3">
                      {c.payment?.is_disbursed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eff5ea] px-2.5 py-0.5 text-[10px] font-bold text-olive-dark">
                          <CheckCircle2 className="h-3 w-3" />
                          Sudah Cair
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fef3e2] px-2.5 py-0.5 text-[10px] font-bold text-[#b54708]">
                          <Clock className="h-3 w-3" />
                          Belum Cair
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 font-mono text-[11px] text-slate-500">
                      {c.payment?.disbursed_at
                        ? new Date(c.payment.disbursed_at).toLocaleDateString("id-ID")
                        : "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
