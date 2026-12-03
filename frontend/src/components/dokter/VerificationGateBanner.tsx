"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Clock, FileWarning, ShieldAlert } from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";

export function VerificationGateBanner() {
  const { verification, hasHydrated } = useDoctorPortalStore();

  if (!hasHydrated || verification.verification_status === "verified") {
    return null;
  }

  const status = verification.verification_status;
  const hasSubmitted = Boolean(verification.submitted_at);

  if (status === "pending" && !hasSubmitted) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f9dbaf] bg-[#fef3e2] px-5 py-4 text-[#7a2e0e]">
        <div className="flex items-start gap-3">
          <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-[#b54708]" />
          <div>
            <p className="text-sm font-bold">Lengkapi berkas verifikasi STR & SIP</p>
            <p className="mt-0.5 text-xs">
              Selama akun belum terverifikasi, profil Anda belum tampil di pencarian peternak dan tombol Terima/Tolak konsultasi dinonaktifkan.
            </p>
          </div>
        </div>
        <Link
          href="/profil?daftar_dokter=1#verifikasi-dokter"
          className="rounded-xl bg-[#b54708] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
        >
          Lengkapi Berkas Verifikasi
        </Link>
      </div>
    );
  }

  if (status === "pending" && hasSubmitted) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-accent/40 bg-[#eef7f8] px-5 py-4 text-teal-dark">
        <div className="flex items-start gap-3">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-teal-primary" />
          <div>
            <p className="text-sm font-bold">Berkas sedang ditinjau admin</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Tim admin sedang memvalidasi STR, SIP, dan ijazah Anda. Fitur terima/tolak konsultasi akan aktif otomatis setelah status disetujui.
            </p>
          </div>
        </div>
        <Link
          href="/profil?daftar_dokter=1#verifikasi-dokter"
          className="rounded-xl border border-teal-primary/30 bg-white px-4 py-2 text-xs font-bold text-teal-dark hover:bg-slate-50"
        >
          Lihat Status Berkas
        </Link>
      </div>
    );
  }

  if (status === "revision") {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f9dbaf] bg-[#fef3e2] px-5 py-4 text-[#7a2e0e]">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#b54708]" />
          <div>
            <p className="text-sm font-bold">Berkas memerlukan revisi</p>
            <p className="mt-0.5 text-xs">
              Catatan admin: <strong>{verification.revision_note || "Mohon periksa kembali kejelasan dokumen STR/SIP."}</strong>
            </p>
          </div>
        </div>
        <Link
          href="/profil?daftar_dokter=1#verifikasi-dokter"
          className="rounded-xl bg-[#b54708] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
        >
          Unggah Ulang
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f5c2be] bg-[#fdecea] px-5 py-4 text-[#b42318]">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-bold">Verifikasi dokter ditolak</p>
          <p className="mt-0.5 text-xs">
            Alasan penolakan: <strong>{verification.rejection_reason || "Berkas tidak memenuhi ketentuan."}</strong>
          </p>
        </div>
      </div>
      <Link
        href="/profil?daftar_dokter=1#verifikasi-dokter"
        className="rounded-xl bg-[#b42318] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
      >
        Detail Verifikasi
      </Link>
    </div>
  );
}

