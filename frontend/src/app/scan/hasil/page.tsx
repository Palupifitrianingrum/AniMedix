"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  AlertTriangle,
  Stethoscope,
  MapPin,
  RefreshCw,
  CheckCircle2,
  FileText,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { Button, Badge } from "@/components/ui";
import type { Doctor } from "@/data/doctors";
import { rupiah } from "@/lib/format";
import { getAccessToken } from "@/lib/api";
import { vetsService } from "@/services/vets";
import { useScanStore } from "@/store/useScanStore";
import { useLivestockStore } from "@/store/useLivestockStore";

export default function HasilScanPage() {
  const router = useRouter();
  const { currentResult, history, resetCurrentScan } = useScanStore();
  const livestock = useLivestockStore((s) => s.livestock);

  // Gunakan currentResult atau hasil terakhir dari history jika ada
  const result = currentResult || history[0];
  const [recommendedVets, setRecommendedVets] = React.useState<Doctor[]>([]);
  const [resolvedImageUrl, setResolvedImageUrl] = React.useState<string | null>(
    null
  );

  const rawImageUrl = result?.imageUrl ?? null;
  React.useEffect(() => {
    if (!rawImageUrl) {
      setResolvedImageUrl(null);
      return;
    }
    if (!rawImageUrl.includes("/api/scans/")) {
      setResolvedImageUrl(rawImageUrl);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    const token = getAccessToken();
    fetch(rawImageUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedImageUrl(objectUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rawImageUrl]);

  const recSpec = result?.diagnosis.recommendedSpecialization;
  React.useEffect(() => {
    if (!result) return;
    let active = true;
    const specParam = recSpec && recSpec !== "umum" ? recSpec : undefined;
    vetsService
      .list(specParam ? { specialization: specParam } : undefined)
      .then((rows) => {
        if (!active) return;
        if (rows.length > 0) {
          setRecommendedVets(rows.slice(0, 3));
        } else if (specParam) {
          vetsService
            .list()
            .then((all) => {
              if (active) setRecommendedVets(all.slice(0, 3));
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [result, recSpec]);

  if (!result) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-teal-tint text-teal-base flex items-center justify-center mb-4 shadow-xs">
          <Sparkles className="w-8 h-8" />
        </div>
        <h2 className="font-display text-2xl text-teal-dark mb-2">Belum Ada Hasil Scan</h2>
        <p className="text-sm text-slate-500 mb-6">
          Silakan ambil foto atau unggah gambar bagian tubuh hewan ternak untuk memulai diagnosis AI.
        </p>
        <Button
          variant="teal"
          shape="rounded"
          onClick={() => router.push("/scan")}
        >
          Mulai Scan Sekarang
        </Button>
      </div>
    );
  }

  const {
    diagnosis,
    imageUrl,
    createdAt,
    id,
    source,
    species,
    symptomsDescription,
    animalData,
    animalId,
    animalName,
    isUnregistered,
  } = result;

  const sourceLabel =
    source === "camera"
      ? "Kamera Langsung"
      : source === "upload"
      ? "Unggah Galeri"
      : "Gejala & Data (Tanpa Foto)";

  const getRiskBadgeVariant = (risk: string) => {
    switch (risk) {
      case "Tinggi":
        return "danger";
      case "Sedang":
        return "warning";
      case "Rendah":
      default:
        return "success";
    }
  };

  const formattedDate = new Date(createdAt).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="w-full flex flex-col gap-8 pb-12">
      {/* Top Banner Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-hairline">
        <div>
          <span className="text-xs text-slate-400 font-mono block mb-1">
            Ref: {id}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl text-teal-dark tracking-tight">
            Laporan Analisis Kesehatan Ternak
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Dipindai pada {formattedDate} via {sourceLabel}
            {species ? ` • Jenis: ${species}` : ""}
          </p>
          {animalId ? (
            <Link
              href={`/ternak/${animalId}`}
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#133539] text-[#f8fafc] px-3 py-1 text-xs font-medium hover:bg-[#1f646b] transition-colors"
            >
              <span className="font-mono text-[#21abb8]">
                {livestock.find((a) => a.id === animalId)?.tagId || animalId}
              </span>
              {animalName && <span>• {animalName}</span>}
              <span className="text-white/60">• Tersimpan di Rekam Medis</span>
            </Link>
          ) : isUnregistered ? (
            <span className="mt-2 inline-flex items-center rounded-full bg-slate-100 border border-slate-200 text-slate-600 px-3 py-1 text-xs font-medium">
              Ternak Tak Terdaftar
            </span>
          ) : null}
        </div>

        {/* Action Top Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              resetCurrentScan();
              router.push("/scan");
            }}
            className="inline-flex items-center justify-center font-bold text-sm px-4 py-2 gap-1.5 rounded-2xl bg-white hover:bg-slate-50 text-teal-dark border border-slate-200 transition-all shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-teal-base" />
            <span>Scan Ulang</span>
          </button>
          <Link href="/dokter">
            <Button
              variant="teal"
              shape="rounded"
              size="sm"
              className="shadow-sm"
            >
              <Stethoscope className="w-4 h-4 mr-1.5" /> Konsultasi Dokter
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Grid: Left (Visual Capture) vs Right (Clinical Diagnosis) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (5 cols): Citra Hasil Scan & Metrik AI */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Citra Hasil Scan atau Ringkasan Input Gejala */}
          {imageUrl ? (
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-border-hairline">
              {resolvedImageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolvedImageUrl}
                  alt="Foto hasil scan hewan"
                  className="w-full h-[320px] sm:h-[380px] object-cover"
                />
              ) : (
                <div className="w-full h-[320px] sm:h-[380px] animate-pulse bg-slate-800/60" />
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-border-hairline bg-white p-6 space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-teal-base">
                <FileText className="w-4 h-4" />
                <span>Pemeriksaan Tanpa Foto</span>
              </div>
              <h3 className="font-display text-lg text-teal-dark">
                Analisis Berbasis Gejala &amp; Data {species || "Ternak"}
              </h3>
              {symptomsDescription && (
                <p className="text-sm text-slate-600 leading-relaxed">
                  {symptomsDescription}
                </p>
              )}
            </div>
          )}

          {(symptomsDescription || animalData) && (
            <div className="rounded-2xl border border-border-hairline bg-white p-5 space-y-3 text-xs text-slate-600">
              <span className="font-bold uppercase tracking-wider text-slate-400 block">
                Data Pemeriksaan Peternak
              </span>
              {imageUrl && symptomsDescription && (
                <p className="text-sm text-teal-dark leading-relaxed">
                  <b className="font-semibold">Gejala:</b> {symptomsDescription}
                </p>
              )}
              {animalData && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {animalData.age && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="block text-[10px] uppercase text-slate-400 font-bold">Usia</span>
                      <span className="font-semibold text-teal-dark">{animalData.age}</span>
                    </div>
                  )}
                  {animalData.weight && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="block text-[10px] uppercase text-slate-400 font-bold">Bobot</span>
                      <span className="font-semibold text-teal-dark">{animalData.weight}</span>
                    </div>
                  )}
                  {animalData.duration && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="block text-[10px] uppercase text-slate-400 font-bold">Lama Gejala</span>
                      <span className="font-semibold text-teal-dark">{animalData.duration}</span>
                    </div>
                  )}
                  {animalData.notes && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2 col-span-2">
                      <span className="block text-[10px] uppercase text-slate-400 font-bold">Catatan</span>
                      <span className="font-semibold text-teal-dark">{animalData.notes}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Unified KPI Summary Card */}
          <div className="bg-white border border-border-hairline rounded-2xl grid grid-cols-2 divide-x divide-border-hairline overflow-hidden">
            <div className="p-4 sm:p-5 flex flex-col justify-center">
              <span className="text-xs text-slate-500 font-semibold mb-1">Tingkat Akurasi</span>
              <span className="font-display text-2xl text-teal-base tabular-nums">
                {diagnosis.confidence}%
              </span>
            </div>

            <div className="p-4 sm:p-5 flex flex-col justify-center">
              <span className="text-xs text-slate-500 font-semibold mb-1.5">Tingkat Risiko</span>
              <div>
                <Badge
                  variant={getRiskBadgeVariant(diagnosis.riskLevel) as "success" | "danger" | "warning"}
                  shape="pill"
                  size="md"
                >
                  Risiko {diagnosis.riskLevel}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (7 cols): Unified Clinical Diagnostic Report Sheet */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="bg-white border border-slate-200/90 rounded-2xl divide-y divide-slate-200/80 shadow-2xs overflow-hidden">
            {/* Diagnosis Utama */}
            <div className="p-6 sm:p-7 flex flex-col gap-3">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-teal-base font-semibold">
                  Hasil Analisis
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-teal-dark tracking-tight mt-0.5">
                  {diagnosis.scientificName}
                </h2>
                <p className="text-sm font-serif italic text-teal-base mt-0.5">
                  {diagnosis.diseaseName}
                </p>
              </div>

              <p className="font-body text-sm sm:text-[15px] text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                {diagnosis.summary}
              </p>
            </div>

            {/* Rekomendasi Pertolongan Pertama */}
            <div className="p-6 sm:p-7 flex flex-col gap-3.5 bg-white">
              <h3 className="font-display font-bold text-lg text-teal-dark">
                Protokol Pertolongan Pertama
              </h3>

              <div className="space-y-2.5">
                {diagnosis.firstAidActions.map((action, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 text-sm text-slate-700"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-2 shrink-0" />
                    <span className="leading-relaxed">{action}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Peringatan Biosafety */}
            {diagnosis.treatmentWarnings.length > 0 && (
              <div className="p-6 sm:p-7 flex flex-col gap-3.5 bg-white text-sm text-slate-700">
                <h3 className="font-display font-bold text-lg text-teal-dark">
                  Peringatan Biosafety
                </h3>
                <div className="space-y-1.5">
                  {diagnosis.treatmentWarnings.map((warn, i) => (
                    <p key={i} className="leading-relaxed">{warn}</p>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Rekomendasi Dokter Hewan */}
          {recommendedVets.length > 0 && (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-lg text-teal-dark">
                    Rekomendasi Dokter Hewan
                  </h3>
                  <p className="text-xs text-slate-500">
                    {recSpec && recSpec !== "umum"
                      ? `Sesuai spesialisasi: ${recSpec}`
                      : "Dokter hewan terverifikasi yang tersedia"}
                  </p>
                </div>
                <Link
                  href="/dokter"
                  className="text-xs font-bold text-teal-base hover:underline inline-flex items-center gap-1"
                >
                  Lihat semua <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-border-hairline">
                {recommendedVets.map((vet) => (
                  <div
                    key={vet.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-teal-dark">
                        {vet.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        Spesialis {vet.specialization} · {rupiah(vet.fee)}
                      </p>
                    </div>
                    <Link href="/dokter">
                      <Button variant="teal" shape="rounded" size="sm">
                        Konsultasi
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Navigasi Tambahan */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
            <Link
              href="/riwayat"
              className="hover:text-teal-dark flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-4 h-4 text-slate-400" />
              <span>Lihat di Riwayat Pemeriksaan</span>
            </Link>
            <Link
              href="/klinik"
              className="hover:text-teal-dark flex items-center gap-1.5 transition-colors"
            >
              <MapPin className="w-4 h-4 text-slate-400" />
              <span>Temukan Klinik Hewan Terdekat</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
