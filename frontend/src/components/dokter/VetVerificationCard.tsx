"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldAlert,
  Stethoscope,
  Upload,
} from "lucide-react";
import {
  VetVerificationStatus,
  doctorPortalService,
} from "@/services/doctorPortal";
import { cn } from "@/lib/utils";

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function validateUpload(file: File | null, label: string): string | null {
  if (!file) return `${label} wajib diunggah.`;
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `${label} harus berformat PDF, JPG, atau PNG.`;
  }
  if (file.size > MAX_SIZE_BYTES) {
    return `${label} melebihi batas maksimal 5 MB.`;
  }
  return null;
}

export function VetVerificationCard({
  verification,
  onUpdated,
}: {
  verification: VetVerificationStatus;
  onUpdated: (v: VetVerificationStatus) => void;
}) {
  const [strNumber, setStrNumber] = React.useState(verification.str_number || "");
  const [sipNumber, setSipNumber] = React.useState(verification.sip_number || "");
  const [strFile, setStrFile] = React.useState<File | null>(null);
  const [sipFile, setSipFile] = React.useState<File | null>(null);
  const [diplomaFile, setDiplomaFile] = React.useState<File | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    setStrNumber(verification.str_number || "");
    setSipNumber(verification.sip_number || "");
  }, [verification.str_number, verification.sip_number]);

  const status = verification.verification_status;
  const isVerified = status === "verified";
  const hasSubmitted = Boolean(verification.submitted_at);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!strNumber.trim() || !sipNumber.trim()) {
      setErrorMsg("Nomor STR dan Nomor SIP wajib diisi.");
      return;
    }

    const errStr = validateUpload(strFile, "Berkas STR");
    if (errStr) return setErrorMsg(errStr);
    const errSip = validateUpload(sipFile, "Berkas SIP");
    if (errSip) return setErrorMsg(errSip);
    const errDip = validateUpload(diplomaFile, "Ijazah Dokter Hewan");
    if (errDip) return setErrorMsg(errDip);

    const fd = new FormData();
    fd.append("str_number", strNumber.trim());
    fd.append("sip_number", sipNumber.trim());
    if (strFile) fd.append("str_file", strFile);
    if (sipFile) fd.append("sip_file", sipFile);
    if (diplomaFile) fd.append("diploma_file", diplomaFile);

    setIsSubmitting(true);
    try {
      const updated = await doctorPortalService.submitVerification(fd);
      onUpdated(updated);
      setSuccessMsg(
        "Berkas berhasil diunggah dan masuk ke antrean verifikasi Admin."
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengirim berkas verifikasi. Pastikan ukuran dan format file sesuai."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="verifikasi-dokter"
      className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-8 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
            <Stethoscope className="h-3.5 w-3.5" />
            Pendaftaran & Verifikasi Dokter Hewan
          </span>
          <h2 className="mt-1 font-display text-2xl text-teal-dark">
            Verifikasi STR, SIP & Ijazah
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Unggah berkas izin praktik (PDF/JPG/PNG, maks. 5 MB per berkas). Setelah disetujui admin, akun Anda aktif sebagai Dokter Hewan di AniMedix.
          </p>
        </div>

        {isVerified && (
          <Link
            href="/dashboard/dokter"
            className="rounded-xl bg-teal-dark px-4 py-2.5 text-xs font-bold text-white transition hover:bg-teal-primary"
          >
            Buka Dashboard Dokter →
          </Link>
        )}
      </div>

      {/* Status Banner */}
      {status === "pending" && hasSubmitted && (
        <div className="flex items-start gap-3 rounded-xl border border-teal-accent/40 bg-[#eef7f8] p-4 text-xs text-teal-dark">
          <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-primary" />
          <div>
            <p className="font-bold">Berkas sedang ditinjau admin</p>
            <p className="mt-0.5 text-slate-600">
              Dokumen Anda sudah masuk ke antrean verifikasi admin. Anda akan mendapat akses Dashboard Dokter setelah disetujui.
            </p>
          </div>
        </div>
      )}

      {status === "revision" && (
        <div className="flex items-start gap-3 rounded-xl border border-[#f9dbaf] bg-[#fef3e2] p-4 text-xs text-[#7a2e0e]">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#b54708]" />
          <div>
            <p className="font-bold">Berkas memerlukan revisi — silakan unggah ulang</p>
            <p className="mt-0.5">
              Catatan admin: <strong>{verification.revision_note || "Periksa kembali kejelasan dokumen."}</strong>
            </p>
          </div>
        </div>
      )}

      {status === "rejected" && (
        <div className="flex items-start gap-3 rounded-xl border border-[#f5c2be] bg-[#fdecea] p-4 text-xs text-[#b42318]">
          <ShieldAlert className="mt-0.5 h-4.5 w-4.5 shrink-0" />
          <div>
            <p className="font-bold">Pengajuan verifikasi ditolak</p>
            <p className="mt-0.5">
              Alasan: <strong>{verification.rejection_reason || "Berkas tidak valid."}</strong>
            </p>
          </div>
        </div>
      )}

      {isVerified && (
        <div className="flex items-start gap-3 rounded-xl border border-olive-primary/30 bg-[#eff5ea] p-4 text-xs text-olive-dark">
          <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0" />
          <div>
            <p className="font-bold">Akun Anda telah terverifikasi sebagai Dokter Hewan</p>
            <p className="mt-0.5">
              Anda sudah dapat membuka Dashboard Dokter dan menerima konsultasi dari peternak.
            </p>
          </div>
        </div>
      )}

      {/* Stepper */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3.5",
            !hasSubmitted && status === "pending"
              ? "border-teal-primary bg-[#eef7f8]"
              : "border-border-hairline bg-[#f8fafc]"
          )}
        >
          <Upload className="h-4.5 w-4.5 shrink-0 text-teal-primary" />
          <div>
            <p className="text-xs font-bold text-foreground">1. Unggah Berkas</p>
            <p className="text-[11px] text-slate-500">STR, SIP & Ijazah</p>
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3.5",
            (hasSubmitted && status === "pending") || status === "revision"
              ? "border-[#b54708] bg-[#fef3e2]"
              : "border-border-hairline bg-[#f8fafc]"
          )}
        >
          <Clock className="h-4.5 w-4.5 shrink-0 text-teal-primary" />
          <div>
            <p className="text-xs font-bold text-foreground">
              2. {status === "revision" ? "Revisi Dokumen" : "Peninjauan Admin"}
            </p>
            <p className="text-[11px] text-slate-500">Validasi oleh tim admin</p>
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3.5",
            isVerified
              ? "border-olive-primary bg-[#eff5ea]"
              : "border-border-hairline bg-[#f8fafc]"
          )}
        >
          <CheckCircle2
            className={cn(
              "h-4.5 w-4.5 shrink-0",
              isVerified ? "text-olive-dark" : "text-slate-400"
            )}
          />
          <div>
            <p className="text-xs font-bold text-foreground">3. Terverifikasi</p>
            <p className="text-[11px] text-slate-500">Akses Dashboard Dokter</p>
          </div>
        </div>
      </div>

      {/* Form Upload */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-[#f5c2be] bg-[#fdecea] px-4 py-3 text-xs font-semibold text-[#b42318]">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl border border-olive-primary/30 bg-[#eff5ea] px-4 py-3 text-xs font-semibold text-olive-dark">
            {successMsg}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Nomor STR (Surat Tanda Registrasi)
            </label>
            <input
              type="text"
              value={strNumber}
              disabled={isVerified}
              onChange={(e) => setStrNumber(e.target.value)}
              placeholder="Contoh: STR-VET-33010924100812"
              className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 font-mono text-sm outline-none focus:border-teal-accent focus:bg-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Nomor SIP (Surat Izin Praktik)
            </label>
            <input
              type="text"
              value={sipNumber}
              disabled={isVerified}
              onChange={(e) => setSipNumber(e.target.value)}
              placeholder="Contoh: SIP/503/DPK/2025/089"
              className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 font-mono text-sm outline-none focus:border-teal-accent focus:bg-white disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Berkas STR", file: strFile, onChange: setStrFile },
            { label: "Berkas SIP", file: sipFile, onChange: setSipFile },
            { label: "Ijazah Dokter Hewan", file: diplomaFile, onChange: setDiplomaFile },
          ].map((item) => (
            <label
              key={item.label}
              className={cn(
                "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition",
                isVerified
                  ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                  : "cursor-pointer border-border-hairline bg-[#f8fafc] hover:border-teal-accent hover:bg-[#eef7f8]"
              )}
            >
              <FileCheck2 className="h-5 w-5 text-teal-primary" />
              <span className="text-xs font-bold text-foreground">{item.label}</span>
              <span className="text-[11px] text-slate-500">
                {item.file
                  ? `${item.file.name} (${(item.file.size / 1024 / 1024).toFixed(2)} MB)`
                  : "PDF / JPG / PNG (maks 5 MB)"}
              </span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={isVerified}
                className="hidden"
                onChange={(e) => item.onChange(e.target.files?.[0] || null)}
              />
            </label>
          ))}
        </div>

        {!isVerified && (
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-teal-dark px-5 py-2.5 text-xs font-bold text-white transition hover:bg-teal-primary disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting
                ? "Mengirim Berkas..."
                : status === "revision"
                  ? "Unggah Ulang Berkas"
                  : "Kirim Berkas Verifikasi"}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

