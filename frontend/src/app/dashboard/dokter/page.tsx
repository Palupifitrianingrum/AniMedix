"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart3,
  Bell,
  CheckCircle2,
  Clock,
  MessageSquareHeart,
  Star,
  Wallet,
  XCircle,
} from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { ApiConsultation, doctorPortalService } from "@/services/doctorPortal";
import { cn } from "@/lib/utils";
import { toast } from "@/components/dokter/DoctorToast";

function formatIdr(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function getRemainingLabel(startedAt: string | null | undefined, sessionMinutes: number) {
  if (!startedAt) return "Menunggu";
  const endMs = new Date(startedAt).getTime() + sessionMinutes * 60_000;
  const diffSec = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function DoctorDashboardPage() {
  const {
    doctorProfile,
    verification,
    consultations,
    notifications,
    sessionMinutes,
    refreshConsultations,
  } = useDoctorPortalStore();

  const [chartRange, setChartRange] = React.useState<7 | 30>(7);
  const [rejectTarget, setRejectTarget] = React.useState<ApiConsultation | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [, setTick] = React.useState(0);

  // Live countdown tick for active consultations
  React.useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const isVerified = verification.verification_status === "verified";

  const waitingAction = consultations.filter(
    (c) => c.status === "menunggu" && c.payment?.status === "paid"
  );
  const allWaiting = consultations.filter((c) => c.status === "menunggu");
  const activeList = consultations.filter((c) => c.status === "berlangsung");

  const now = new Date();
  const completedThisMonth = consultations.filter((c) => {
    if (c.status !== "selesai") return false;
    const d = new Date(c.ended_at || c.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const netEarnings = consultations
    .filter((c) => c.status === "selesai" && c.payment?.status === "paid")
    .reduce((acc, c) => acc + Number(c.payment?.vet_commission || 0), 0);

  const undisbursedAmount = consultations
    .filter(
      (c) =>
        c.status === "selesai" &&
        c.payment?.status === "paid" &&
        !c.payment?.is_disbursed
    )
    .reduce((acc, c) => acc + Number(c.payment?.vet_commission || 0), 0);

  // Client-side daily revenue chart for 7 or 30 days
  const chartBars = React.useMemo(() => {
    const days: Array<{ label: string; total: number }> = [];
    for (let i = chartRange - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const total = consultations
        .filter((c) => c.status === "selesai" && c.payment?.status === "paid")
        .filter((c) => (c.ended_at || c.created_at).slice(0, 10) === key)
        .reduce((sum, c) => sum + Number(c.payment?.vet_commission || 0), 0);
      days.push({
        label: d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
        total,
      });
    }
    return days;
  }, [consultations, chartRange]);

  const maxBar = Math.max(1, ...chartBars.map((b) => b.total));

  const handleAccept = async (id: string) => {
    if (!isVerified) {
      toast("Akun harus terverifikasi sebelum menerima konsultasi");
      return;
    }
    setBusyId(id);
    try {
      await doctorPortalService.acceptConsultation(id);
      await refreshConsultations();
      toast("Konsultasi diterima dan sesi dimulai");
    } catch (err: unknown) {
      toast(
        err instanceof Error
          ? err.message
          : "Aksi ditolak (403). Pastikan akun terverifikasi dan pembayaran lunas."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast("Alasan penolakan wajib diisi");
      return;
    }
    setBusyId(rejectTarget.id);
    try {
      await doctorPortalService.rejectConsultation(rejectTarget.id, rejectReason.trim());
      await refreshConsultations();
      toast("Konsultasi ditolak dan pembayaran peternak dijadwalkan refund");
      setRejectTarget(null);
      setRejectReason("");
    } catch (err: unknown) {
      toast(
        err instanceof Error
          ? err.message
          : "Gagal menolak konsultasi. Periksa status verifikasi Anda."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
          Ringkasan Dokter Hewan
        </p>
        <h1 className="mt-1 font-display text-[26px] font-bold tracking-tight text-foreground sm:text-[30px]">
          Selamat datang, {doctorProfile.full_name}
        </h1>
      </div>

      {/* 6 Kartu Ringkasan */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Menunggu Tindakan
          </p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">
            {waitingAction.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Sudah lunas, siap diterima</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Sedang Berlangsung
          </p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-teal-primary">
            {activeList.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Sesi chat aktif</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Selesai Bulan Ini
          </p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">
            {completedThisMonth.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Konsultasi tuntas</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Pendapatan Bersih
          </p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums text-teal-dark">
            {formatIdr(netEarnings)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Total komisi selesai</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Belum Cair
          </p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums text-[#b54708]">
            {formatIdr(undisbursedAmount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Menunggu pencairan admin</p>
        </div>

        <div className="rounded-2xl border border-border-hairline bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Rating & Konsultasi
          </p>
          <p className="mt-2 flex items-center gap-1 font-display text-2xl font-bold tabular-nums text-foreground">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            {doctorProfile.rating_avg.toFixed(1)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {doctorProfile.total_consultations} total konsultasi
          </p>
        </div>
      </section>

      {/* Panel Perlu Tindakan + Konsultasi Aktif */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border-hairline bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                Perlu Tindakan
              </h2>
              <p className="text-xs text-slate-500">
                Permintaan konsultasi berstatus menunggu konfirmasi dokter.
              </p>
            </div>
            <Link
              href="/dashboard/dokter/konsultasi"
              className="text-xs font-bold text-teal-primary hover:underline"
            >
              Semua konsultasi →
            </Link>
          </div>

          {allWaiting.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-hairline bg-[#f8fafc] p-8 text-center text-xs text-slate-500">
              Tidak ada permintaan konsultasi yang menunggu tindakan saat ini.
            </div>
          ) : (
            <div className="space-y-3">
              {allWaiting.map((c) => {
                const isPaid = c.payment?.status === "paid";
                return (
                  <div
                    key={c.id}
                    className="flex flex-col gap-3 rounded-xl border border-border-hairline bg-[#fbfdfe] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="font-display text-sm text-foreground">
                          {c.user_name}
                        </strong>
                        {!isPaid ? (
                          <span className="rounded-full bg-[#fef3e2] px-2.5 py-0.5 text-[10px] font-bold text-[#b54708]">
                            Menunggu pembayaran
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#eff5ea] px-2.5 py-0.5 text-[10px] font-bold text-olive-dark">
                            Lunas • Komisi {formatIdr(Number(c.payment?.vet_commission || 0))}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {c.notes || "Tidak ada catatan tambahan dari peternak."}
                      </p>
                    </div>

                    {isPaid && (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={!isVerified || busyId === c.id}
                          onClick={() => void handleAccept(c.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-teal-dark px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-primary disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Terima
                        </button>
                        <button
                          type="button"
                          disabled={!isVerified || busyId === c.id}
                          onClick={() => setRejectTarget(c)}
                          className="inline-flex items-center gap-1 rounded-xl border border-border-hairline bg-white px-3 py-2 text-xs font-bold text-[#b42318] transition hover:bg-[#fdecea] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Konsultasi Aktif + Notifikasi Terbaru */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquareHeart className="h-4.5 w-4.5 text-teal-primary" />
              <h2 className="font-display text-base font-bold text-foreground">
                Konsultasi Aktif
              </h2>
            </div>

            {activeList.length === 0 ? (
              <p className="rounded-xl bg-[#f8fafc] p-4 text-center text-xs text-slate-500">
                Belum ada sesi konsultasi yang sedang berlangsung.
              </p>
            ) : (
              <div className="space-y-3">
                {activeList.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-teal-accent/30 bg-[#eef7f8] p-3.5"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-foreground">
                        {c.user_name}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs font-bold text-teal-dark">
                        <Clock className="h-3.5 w-3.5" />
                        Sisa waktu: {getRemainingLabel(c.started_at, sessionMinutes)}
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/dokter/konsultasi/${c.id}`}
                      className="rounded-xl bg-teal-dark px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-primary"
                    >
                      Masuk ruang chat
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-teal-primary" />
                <h2 className="font-display text-base font-bold text-foreground">
                  Notifikasi Terbaru (5)
                </h2>
              </div>
              <Link
                href="/dashboard/dokter/notifikasi"
                className="text-xs font-bold text-teal-primary hover:underline"
              >
                Semua →
              </Link>
            </div>

            {notifications.length === 0 ? (
              <p className="rounded-xl bg-[#f8fafc] p-4 text-center text-xs text-slate-500">
                Belum ada notifikasi masuk.
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.slice(0, 5).map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "rounded-xl border border-border-hairline p-3 text-xs",
                      !n.is_read ? "bg-[#eef7f8]" : "bg-[#f8fafc]"
                    )}
                  >
                    <p className="font-bold text-foreground">{n.title}</p>
                    <p className="mt-0.5 text-slate-600">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Grafik Pendapatan 7 / 30 Hari */}
      <section className="rounded-2xl border border-border-hairline bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4.5 w-4.5 text-teal-primary" />
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                Grafik Pendapatan Komisi ({chartRange} Hari Terakhir)
              </h2>
              <p className="text-xs text-slate-500">
                Dihitung dari konsultasi selesai dengan pembayaran lunas.
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 rounded-xl border border-border-hairline bg-[#f8fafc] p-1">
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setChartRange(days)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-bold transition cursor-pointer",
                  chartRange === days ? "bg-teal-dark text-white" : "text-slate-600"
                )}
              >
                {days} Hari
              </button>
            ))}
          </div>
        </div>

        <div className="flex h-40 items-end gap-1.5 overflow-x-auto pt-4">
          {chartBars.map((bar, idx) => {
            const pct = Math.max(6, Math.round((bar.total / maxBar) * 100));
            return (
              <div
                key={idx}
                className="flex min-w-[22px] flex-1 flex-col items-center gap-1.5"
                title={`${bar.label}: ${formatIdr(bar.total)}`}
              >
                <div className="flex h-28 w-full items-end">
                  <div
                    style={{ height: `${bar.total > 0 ? pct : 4}%` }}
                    className={cn(
                      "w-full rounded-t-md transition-all",
                      bar.total > 0 ? "bg-teal-primary" : "bg-slate-200"
                    )}
                  />
                </div>
                {(chartRange === 7 || idx % 5 === 0) && (
                  <span className="font-mono text-[10px] text-slate-400">{bar.label}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Modal Tolak Konsultasi */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              Tolak Permintaan Konsultasi
            </h3>
            <p className="mt-1 text-xs text-[#b42318]">
              Perhatian: Menolak konsultasi akan memicu pengembalian dana (refund) penuh ke peternak ({rejectTarget.user_name}).
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan (wajib diisi)..."
              className="mt-3 w-full rounded-xl border border-border-hairline p-3 text-sm outline-none focus:border-teal-accent"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason("");
                }}
                className="rounded-xl border border-border-hairline px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === rejectTarget.id}
                onClick={() => void handleConfirmReject()}
                className="rounded-xl bg-[#b42318] px-4 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
              >
                Tolak & Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
