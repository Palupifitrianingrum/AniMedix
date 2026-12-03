"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  Star,
  User,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  ApiAnimalBrief,
  ApiChatMessage,
  ApiConsultation,
  doctorPortalService,
} from "@/services/doctorPortal";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { cn } from "@/lib/utils";
import { toast } from "@/components/dokter/DoctorToast";

function formatIdr(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function DoctorConsultationRoomPage() {
  const params = useParams<{ id: string }>();
  const consultationId = params?.id || "";

  const {
    doctorProfile,
    verification,
    sessionMinutes,
    refreshConsultations,
  } = useDoctorPortalStore();

  const [consultation, setConsultation] = React.useState<ApiConsultation | null>(null);
  const [messages, setMessages] = React.useState<ApiChatMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");
  const [completeOpen, setCompleteOpen] = React.useState(false);
  const [remainingSeconds, setRemainingSeconds] = React.useState<number | null>(null);

  const lastMessageTimeRef = React.useRef<string | undefined>(undefined);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const isVerified = verification.verification_status === "verified";

  const loadInitial = React.useCallback(async () => {
    if (!consultationId) return;
    setLoading(true);
    const [c, msgs] = await Promise.all([
      doctorPortalService.getConsultation(consultationId),
      doctorPortalService.listMessages(consultationId).catch(() => []),
    ]);
    setConsultation(c);
    setMessages(msgs);
    if (msgs.length > 0) {
      lastMessageTimeRef.current = msgs[msgs.length - 1].sent_at;
    }
    setLoading(false);
  }, [consultationId]);

  React.useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Countdown timer when status === "berlangsung"
  React.useEffect(() => {
    if (!consultation || consultation.status !== "berlangsung" || !consultation.started_at) {
      setRemainingSeconds(null);
      return;
    }
    const updateTimer = () => {
      const endMs =
        new Date(consultation.started_at!).getTime() + sessionMinutes * 60_000;
      const diff = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };
    updateTimer();
    const t = setInterval(updateTimer, 1000);
    return () => clearInterval(t);
  }, [consultation?.status, consultation?.started_at, sessionMinutes]);

  // Polling messages every 4 seconds ONLY while status === "berlangsung"
  React.useEffect(() => {
    if (!consultation || consultation.status !== "berlangsung") return;
    const interval = setInterval(async () => {
      try {
        const fresh = await doctorPortalService.listMessages(
          consultation.id,
          lastMessageTimeRef.current
        );
        if (fresh.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev, ...fresh.filter((m) => !seen.has(m.id))];
            lastMessageTimeRef.current = merged[merged.length - 1].sent_at;
            return merged;
          });
        }
      } catch {
        // Refresh consultation status in case backend auto-closed the session
        const latest = await doctorPortalService.getConsultation(consultation.id);
        if (latest) setConsultation(latest);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [consultation?.id, consultation?.status]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const isExpired = remainingSeconds !== null && remainingSeconds <= 0;
  const canChat = consultation?.status === "berlangsung" && !isExpired;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultation || !draft.trim() || !canChat) return;
    setSending(true);
    try {
      const msg = await doctorPortalService.sendMessage(consultation.id, draft.trim());
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        if (seen.has(msg.id)) return prev;
        lastMessageTimeRef.current = msg.sent_at;
        return [...prev, msg];
      });
      setDraft("");
    } catch (err: unknown) {
      toast(
        err instanceof Error
          ? err.message
          : "Sesi konsultasi telah berakhir atau ditutup otomatis oleh server."
      );
      const latest = await doctorPortalService.getConsultation(consultation.id);
      if (latest) setConsultation(latest);
    } finally {
      setSending(false);
    }
  };

  const handleAccept = async () => {
    if (!consultation) return;
    try {
      const updated = await doctorPortalService.acceptConsultation(consultation.id);
      setConsultation(updated);
      await refreshConsultations();
      toast("Konsultasi diterima, sesi dimulai");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menerima konsultasi (403)");
    }
  };

  const handleReject = async () => {
    if (!consultation || !rejectReason.trim()) {
      toast("Alasan penolakan wajib diisi");
      return;
    }
    try {
      const updated = await doctorPortalService.rejectConsultation(
        consultation.id,
        rejectReason.trim()
      );
      setConsultation(updated);
      setRejectOpen(false);
      await refreshConsultations();
      toast("Konsultasi ditolak dan pembayaran peternak akan di-refund");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menolak konsultasi");
    }
  };

  const handleComplete = async () => {
    if (!consultation) return;
    try {
      const updated = await doctorPortalService.completeConsultation(consultation.id);
      setConsultation(updated);
      setCompleteOpen(false);
      await refreshConsultations();
      toast("Konsultasi berhasil diakhiri");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal mengakhiri konsultasi");
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-border-hairline bg-white p-10 text-center text-sm text-slate-500">
        Memuat ruang konsultasi...
      </div>
    );
  }

  if (!consultation) {
    return (
      <div className="rounded-2xl border border-border-hairline bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-600">Konsultasi tidak ditemukan.</p>
        <Link
          href="/dashboard/dokter/konsultasi"
          className="mt-4 inline-block text-xs font-bold text-teal-primary hover:underline"
        >
          ← Kembali ke daftar konsultasi
        </Link>
      </div>
    );
  }

  const animalDetail: ApiAnimalBrief | null =
    consultation.animal_detail ??
    (typeof consultation.animal === "object" ? consultation.animal : null);

  const timerText =
    remainingSeconds !== null
      ? `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(
          remainingSeconds % 60
        ).padStart(2, "0")}`
      : consultation.status === "selesai"
        ? "Selesai"
        : "-";

  const timerWarning = remainingSeconds !== null && remainingSeconds < 300;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/dokter/konsultasi"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Konsultasi
        </Link>
        <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-bold uppercase text-slate-700">
          Status: {consultation.status}
        </span>
      </div>

      {/* Layout 2 Kolom */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Kiri: Chat (7 cols) */}
        <section className="flex min-h-[600px] flex-col rounded-2xl border border-border-hairline bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border-hairline px-5 py-4">
            <div>
              <h1 className="font-display text-base font-bold text-foreground">
                Ruang Chat — {consultation.user_name}
              </h1>
              <p className="text-xs text-slate-500">
                {consultation.status === "berlangsung"
                  ? "Polling pesan aktif setiap 4 detik"
                  : "Mode baca saja"}
              </p>
            </div>
            {remainingSeconds !== null && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold",
                  timerWarning
                    ? "bg-[#fdecea] text-[#b42318]"
                    : "bg-[#eef7f8] text-teal-dark"
                )}
              >
                <Clock className="h-3.5 w-3.5" />
                {timerText}
              </span>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f8fafc] p-5">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Belum ada pesan dalam sesi ini.
              </p>
            ) : (
              messages.map((m) => {
                const isDoc = m.sender === doctorProfile.id || m.sender === consultation.vet;
                return (
                  <div
                    key={m.id}
                    className={cn("flex flex-col", isDoc ? "items-end" : "items-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-4 py-3 text-sm",
                        isDoc
                          ? "rounded-br-sm bg-teal-dark text-white"
                          : "rounded-bl-sm border border-border-hairline bg-white text-foreground"
                      )}
                    >
                      <p className="text-[11px] font-bold opacity-75">{m.sender_name}</p>
                      <p className="mt-1 leading-relaxed">{m.message}</p>
                      <p className="mt-1 text-right font-mono text-[10px] opacity-70">
                        {new Date(m.sent_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-border-hairline p-4"
          >
            <input
              type="text"
              value={draft}
              disabled={!canChat || sending}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                canChat
                  ? "Tulis pesan untuk peternak..."
                  : isExpired
                    ? "Waktu sesi telah habis"
                    : "Chat hanya aktif saat status Berlangsung"
              }
              className="h-10 flex-1 rounded-xl border border-border-hairline bg-[#f8fafc] px-4 text-sm outline-none focus:border-teal-accent focus:bg-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canChat || !draft.trim() || sending}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-dark px-4 text-xs font-bold text-white transition hover:bg-teal-primary disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim
            </button>
          </form>
        </section>

        {/* Kanan: Panel Info & Aksi (5 cols) */}
        <aside className="space-y-4 lg:col-span-5">
          {/* Info Peternak */}
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-teal-primary" />
              <h2 className="font-display text-sm font-bold text-foreground">
                Data Peternak
              </h2>
            </div>
            <p className="mt-2 text-sm font-bold text-foreground">{consultation.user_name}</p>
            <p className="text-xs text-slate-500">
              Kontak: {consultation.user_phone || "Tersedia via ruang chat"}
            </p>
          </section>

          {/* Info Hewan */}
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <h2 className="font-display text-sm font-bold text-foreground">
              Data Hewan Ternak
            </h2>
            {!animalDetail ? (
              <p className="mt-2 text-xs text-slate-500">
                Peternak tidak menautkan profil hewan tertentu pada konsultasi ini.
              </p>
            ) : (
              <div className="mt-2 space-y-1.5 text-xs">
                <p><strong>Nama/Kode:</strong> {animalDetail.name_or_code || "-"}</p>
                <p><strong>Jenis:</strong> {animalDetail.species || "-"}</p>
                <p><strong>Ras:</strong> {animalDetail.breed || "-"}</p>
                <p><strong>Kelompok Umur:</strong> {animalDetail.age_group || "-"}</p>
                {animalDetail.history && (
                  <p><strong>Riwayat:</strong> {animalDetail.history}</p>
                )}
              </div>
            )}
          </section>

          {/* Catatan Peternak / Hasil Scan AI */}
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <h2 className="font-display text-sm font-bold text-foreground">
              Catatan Peternak / Ringkasan Scan AI
            </h2>
            <p className="mt-2 rounded-xl bg-[#f8fafc] p-3 text-xs leading-relaxed text-slate-700">
              {consultation.notes || "Tidak ada catatan."}
            </p>
          </section>

          {/* Pembayaran */}
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-teal-primary" />
              <h2 className="font-display text-sm font-bold text-foreground">
                Pembayaran & Komisi
              </h2>
            </div>
            <div className="mt-2 space-y-1 text-xs">
              <p>
                <strong>Tarif:</strong> {formatIdr(Number(consultation.payment?.amount || 0))}
              </p>
              <p>
                <strong>Komisi Dokter:</strong>{" "}
                <span className="font-mono font-bold text-teal-dark">
                  {formatIdr(Number(consultation.payment?.vet_commission || 0))}
                </span>
              </p>
              <p>
                <strong>Status Pembayaran:</strong>{" "}
                <span className="uppercase font-bold">{consultation.payment?.status || "-"}</span>
              </p>
            </div>
          </section>

          {/* Aksi */}
          <section className="rounded-2xl border border-border-hairline bg-white p-5">
            {consultation.status === "menunggu" && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!isVerified || consultation.payment?.status !== "paid"}
                  onClick={() => void handleAccept()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-dark py-2.5 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Terima Konsultasi
                </button>
                <button
                  type="button"
                  disabled={!isVerified || consultation.payment?.status !== "paid"}
                  onClick={() => setRejectOpen(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#f5c2be] bg-[#fdecea] py-2.5 text-xs font-bold text-[#b42318] disabled:opacity-45 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  Tolak
                </button>
              </div>
            )}

            {consultation.status === "berlangsung" && (
              <button
                type="button"
                onClick={() => setCompleteOpen(true)}
                className="w-full rounded-xl bg-[#b42318] py-2.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
              >
                Akhiri Konsultasi
              </button>
            )}

            {consultation.status === "selesai" && (
              <div className="text-xs">
                <p className="font-bold text-olive-dark">Sesi telah selesai.</p>
                {consultation.review ? (
                  <div className="mt-2 rounded-xl bg-[#f8fafc] p-3">
                    <p className="flex items-center gap-1 font-bold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400" />
                      Ulasan Peternak: {consultation.review.rating}/5
                    </p>
                    <p className="mt-1 text-slate-600">{consultation.review.comment}</p>
                  </div>
                ) : (
                  <p className="mt-1 text-slate-500">Peternak belum memberikan ulasan.</p>
                )}
              </div>
            )}

            {consultation.status === "ditolak" && (
              <p className="text-xs text-[#b42318]">
                Alasan penolakan: {consultation.rejection_reason || "-"}
              </p>
            )}
          </section>
        </aside>
      </div>

      {/* Modal Tolak */}
      {rejectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              Tolak Konsultasi
            </h3>
            <p className="mt-1 text-xs text-[#b42318]">
              Pembayaran peternak akan dikembalikan (refund) secara otomatis.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Alasan penolakan wajib diisi..."
              className="mt-3 w-full rounded-xl border border-border-hairline p-3 text-sm outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOpen(false)}
                className="rounded-xl border border-border-hairline px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleReject()}
                className="rounded-xl bg-[#b42318] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Tolak & Refund
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Akhiri Konsultasi */}
      {completeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              Akhiri Sesi Konsultasi?
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Setelah diakhiri, ruang chat menjadi read-only dan komisi konsultasi akan dicatat sebagai pendapatan Anda.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompleteOpen(false)}
                className="rounded-xl border border-border-hairline px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleComplete()}
                className="rounded-xl bg-teal-dark px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Ya, Akhiri Konsultasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

