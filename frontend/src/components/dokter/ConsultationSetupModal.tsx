"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  FileText,
  FileX2,
  Loader2,
  Plus,
  ScanLine,
  Tag,
  X,
} from "lucide-react";
import { Avatar, Badge, Button, Modal } from "@/components/ui";
import type { Doctor } from "@/data/doctors";
import { getAccessToken } from "@/lib/api";
import { rupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConsultationContextPayload } from "@/store/useConsultationStore";
import {
  LIVESTOCK_SPECIES_OPTIONS,
  useLivestockStore,
  type LivestockRecord,
} from "@/store/useLivestockStore";
import { useScanStore, type ScanResult } from "@/store/useScanStore";
import { useAuthStore } from "@/store/useAuthStore";

export interface ConsultationSetupSubmit {
  animalId: string | null;
  scanId: string | null;
  notes: string;
  context: ConsultationContextPayload;
}

interface ConsultationSetupModalProps {
  doctor: Doctor | null;
  isOpen: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (payload: ConsultationSetupSubmit) => void;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function speciesLabel(species: LivestockRecord["category"]): string {
  return (
    LIVESTOCK_SPECIES_OPTIONS.find((item) => item.value === species)?.label ??
    species
  );
}

function formatScanDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function riskVariant(risk: ScanResult["diagnosis"]["riskLevel"]) {
  if (risk === "Tinggi") return "danger" as const;
  if (risk === "Sedang") return "warning" as const;
  return "success" as const;
}

function buildNotes(parts: string[]): string {
  const joined = parts.filter(Boolean).join("\n\n").trim();
  if (joined.length <= 1000) return joined;
  return `${joined.slice(0, 997)}...`;
}

export function ConsultationSetupModal({
  doctor,
  isOpen,
  isSubmitting = false,
  onClose,
  onConfirm,
}: ConsultationSetupModalProps) {
  const livestock = useLivestockStore((s) => s.livestock);
  const isLivestockLoading = useLivestockStore((s) => s.isLoading);
  const fetchLivestock = useLivestockStore((s) => s.fetchLivestock);
  const scanHistory = useScanStore((s) => s.history);
  const fetchScanHistory = useScanStore((s) => s.fetchHistory);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [animalMode, setAnimalMode] = React.useState<
    "registered" | "unregistered"
  >("registered");
  const [selectedAnimalId, setSelectedAnimalId] = React.useState<string>("");
  const [unregisteredChoice, setUnregisteredChoice] =
    React.useState<string>("none");
  const [extraNotes, setExtraNotes] = React.useState<string>("");

  React.useEffect(() => {
    if (!isOpen) return;
    if (getAccessToken()) {
      fetchLivestock().catch(() => {});
      fetchScanHistory().catch(() => {});
    }
  }, [isOpen, fetchLivestock, fetchScanHistory]);

  React.useEffect(() => {
    if (!isOpen) return;
    setAnimalMode(livestock.length > 0 ? "registered" : "unregistered");
    setSelectedAnimalId(livestock[0]?.id ?? "");
    setUnregisteredChoice("none");
    setExtraNotes("");
  }, [isOpen, doctor?.id, livestock]);

  const userScans = React.useMemo(
    () =>
      currentUserId
        ? scanHistory.filter((scan) => scan.userId === currentUserId)
        : scanHistory,
    [scanHistory, currentUserId]
  );

  const latestScanByAnimal = React.useMemo(() => {
    const map = new Map<string, ScanResult>();
    for (const scan of userScans) {
      if (scan.animalId && !map.has(scan.animalId)) {
        map.set(scan.animalId, scan);
      }
    }
    return map;
  }, [userScans]);

  const unregisteredScans = React.useMemo(
    () =>
      userScans.filter(
        (scan) => scan.isUnregistered === true || !scan.animalId
      ),
    [userScans]
  );

  const selectedAnimal = React.useMemo(
    () => livestock.find((item) => item.id === selectedAnimalId) ?? null,
    [livestock, selectedAnimalId]
  );

  const latestAnimalScan = selectedAnimal
    ? latestScanByAnimal.get(selectedAnimal.id) ?? null
    : null;

  const selectedUnregisteredScan = React.useMemo(
    () =>
      unregisteredChoice === "none"
        ? null
        : unregisteredScans.find((s) => s.id === unregisteredChoice) ?? null,
    [unregisteredChoice, unregisteredScans]
  );

  if (!doctor) return null;

  const canSubmit =
    !isSubmitting &&
    (animalMode === "unregistered" || Boolean(selectedAnimal));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const cleanExtra = extraNotes.trim();

    if (animalMode === "registered" && selectedAnimal) {
      const animalSummary = [
        `[Data Hewan Terdaftar]`,
        `Nama: ${selectedAnimal.name} (${selectedAnimal.tagId})`,
        `Jenis/Ras: ${speciesLabel(selectedAnimal.category)} - ${selectedAnimal.breed}`,
        `Umur/Bobot: ${selectedAnimal.age} / ${selectedAnimal.weight}`,
        selectedAnimal.history
          ? `Catatan Medis: ${selectedAnimal.history}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const scanSummary = latestAnimalScan
        ? [
            `[Hasil Scan Terbaru - ${formatScanDate(latestAnimalScan.createdAt)}]`,
            `Indikasi: ${latestAnimalScan.diagnosis.diseaseName} (${latestAnimalScan.diagnosis.confidence}%, Risiko ${latestAnimalScan.diagnosis.riskLevel})`,
            `Ringkasan: ${latestAnimalScan.diagnosis.summary}`,
            latestAnimalScan.symptomsDescription
              ? `Gejala: ${latestAnimalScan.symptomsDescription}`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";

      const userComplaint = cleanExtra ? `[Keluhan Tambahan]\n${cleanExtra}` : "";
      const notes = buildNotes([animalSummary, scanSummary, userComplaint]);

      onConfirm({
        animalId: UUID_RE.test(selectedAnimal.id) ? selectedAnimal.id : null,
        scanId:
          latestAnimalScan && UUID_RE.test(latestAnimalScan.id)
            ? latestAnimalScan.id
            : null,
        notes,
        context: {
          animalMode: "registered",
          animalId: selectedAnimal.id,
          animalLabel: `${selectedAnimal.name} (${selectedAnimal.tagId})`,
          scanId: latestAnimalScan?.id ?? null,
          scanLabel: latestAnimalScan
            ? `${latestAnimalScan.diagnosis.diseaseName} (${latestAnimalScan.diagnosis.riskLevel})`
            : undefined,
          notes,
        },
      });
      return;
    }

    // Hewan tak terdaftar
    const scanSummary = selectedUnregisteredScan
      ? [
          `[Hewan Tak Terdaftar - Lampiran Riwayat Scan ${formatScanDate(selectedUnregisteredScan.createdAt)}]`,
          selectedUnregisteredScan.species
            ? `Jenis: ${selectedUnregisteredScan.species}`
            : "",
          `Indikasi: ${selectedUnregisteredScan.diagnosis.diseaseName} (${selectedUnregisteredScan.diagnosis.confidence}%, Risiko ${selectedUnregisteredScan.diagnosis.riskLevel})`,
          `Ringkasan: ${selectedUnregisteredScan.diagnosis.summary}`,
          selectedUnregisteredScan.symptomsDescription
            ? `Gejala: ${selectedUnregisteredScan.symptomsDescription}`
            : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "[Hewan Tak Terdaftar - Tanpa Lampiran Data Scan]";

    const userComplaint = cleanExtra ? `[Keluhan]\n${cleanExtra}` : "";
    const notes =
      unregisteredChoice === "none" && !cleanExtra
        ? ""
        : buildNotes([
            unregisteredChoice === "none" ? "[Hewan Tak Terdaftar]" : scanSummary,
            userComplaint,
          ]);

    onConfirm({
      animalId: null,
      scanId:
        selectedUnregisteredScan && UUID_RE.test(selectedUnregisteredScan.id)
          ? selectedUnregisteredScan.id
          : null,
      notes,
      context: {
        animalMode: "unregistered",
        animalId: null,
        animalLabel: "Hewan tidak terdaftar",
        scanId: selectedUnregisteredScan?.id ?? null,
        scanLabel: selectedUnregisteredScan
          ? `${selectedUnregisteredScan.diagnosis.diseaseName} (${selectedUnregisteredScan.diagnosis.riskLevel})`
          : "Tanpa data scan",
        notes,
      },
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      className="max-w-xl items-stretch overflow-hidden p-0 text-left"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 border-b border-border-hairline bg-slate-50/70 px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            name={doctor.name}
            size="md"
            colorPreset={doctor.senior ? "olive" : "neutral"}
          />
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold text-teal-dark">
              Pilih Data Hewan untuk Konsultasi
            </h2>
            <p className="truncate text-xs font-semibold text-slate-600">
              {doctor.name} · Spesialis {doctor.specialization} ·{" "}
              <span className="text-teal-base">{rupiah(doctor.fee)}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Tutup dialog"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700 disabled:opacity-50"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex max-h-[78vh] flex-col">
        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {/* Pilihan 1: Terdaftar vs Tak Terdaftar */}
          <div>
            <p className="mb-2.5 text-sm font-bold text-teal-dark">
              1. Status hewan yang dikonsultasikan
            </p>
            <div
              role="radiogroup"
              aria-label="Status pendaftaran hewan"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={animalMode === "registered"}
                onClick={() => setAnimalMode("registered")}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                  animalMode === "registered"
                    ? "border-teal-base bg-teal-base/5 ring-1 ring-teal-base"
                    : "border-border-hairline bg-white hover:border-slate-300"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    animalMode === "registered"
                      ? "bg-teal-base text-white"
                      : "bg-slate-100 text-slate-500"
                  )}
                >
                  <Tag className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-teal-dark">
                    Hewan Terdaftar
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                    Kirim profil hewan & hasil scan terbarunya otomatis
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={animalMode === "unregistered"}
                onClick={() => setAnimalMode("unregistered")}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                  animalMode === "unregistered"
                    ? "border-teal-base bg-teal-base/5 ring-1 ring-teal-base"
                    : "border-border-hairline bg-white hover:border-slate-300"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    animalMode === "unregistered"
                      ? "bg-teal-base text-white"
                      : "bg-slate-100 text-slate-500"
                  )}
                >
                  <ScanLine className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-teal-dark">
                    Hewan Tak Terdaftar
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                    Pilih dari riwayat scan atau lanjut tanpa data
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Pilihan 2A: Hewan Terdaftar */}
          {animalMode === "registered" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-teal-dark">
                  2. Pilih dari daftar hewan Anda
                </p>
                {isLivestockLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Memuat...
                  </span>
                )}
              </div>

              {livestock.length === 0 ? (
                <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-border-hairline bg-surface-bg px-4 py-6 text-center">
                  <AlertCircle className="h-7 w-7 text-slate-400" />
                  <p className="text-sm font-bold text-teal-dark">
                    Belum ada hewan terdaftar
                  </p>
                  <p className="max-w-xs text-xs text-slate-500">
                    Tambahkan profil hewan di halaman Ternak, atau pilih opsi
                    Hewan Tak Terdaftar.
                  </p>
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    <Link
                      href="/ternak"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-white px-3 py-1.5 text-xs font-bold text-teal-dark hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Daftar Hewan
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="teal"
                      shape="rounded"
                      onClick={() => setAnimalMode("unregistered")}
                    >
                      Pilih Tak Terdaftar
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {livestock.map((item) => {
                      const active = item.id === selectedAnimalId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedAnimalId(item.id)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                            active
                              ? "border-teal-base bg-teal-base/5"
                              : "border-border-hairline bg-white hover:border-slate-300"
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-base font-bold text-teal-dark">
                                {item.name}
                              </span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                {item.tagId}
                              </span>
                            </div>
                            <p className="truncate text-sm text-slate-500">
                              {speciesLabel(item.category)} · {item.breed}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={cn(
                                "flex h-5 w-5 items-center justify-center rounded-full border",
                                active
                                  ? "border-teal-base bg-teal-base text-white"
                                  : "border-slate-300 bg-white"
                              )}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Preview data yang akan dikirim */}
                  {selectedAnimal && (
                    <div className="rounded-xl border border-teal-base/25 bg-teal-base/[0.04] p-4">
                      <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-teal-dark">
                        <FileText className="h-4 w-4 text-teal-base" />
                        Data yang akan dikirim ke dokter
                      </div>
                      <p className="text-sm leading-relaxed text-slate-700">
                        <span className="font-semibold">
                          {selectedAnimal.name}
                        </span>{" "}
                        ({selectedAnimal.tagId}) ·{" "}
                        {speciesLabel(selectedAnimal.category)} ·{" "}
                        {selectedAnimal.age}
                        {selectedAnimal.weight && selectedAnimal.weight !== "-"
                          ? ` / ${selectedAnimal.weight}`
                          : ""}
                      </p>
                      {latestAnimalScan ? (
                        <div className="mt-3 rounded-lg border border-border-hairline bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-teal-dark">
                              Scan Terbaru:{" "}
                              {latestAnimalScan.diagnosis.diseaseName}
                            </span>
                            <Badge
                              variant={riskVariant(
                                latestAnimalScan.diagnosis.riskLevel
                              )}
                            >
                              Risiko {latestAnimalScan.diagnosis.riskLevel} ·{" "}
                              {latestAnimalScan.diagnosis.confidence}%
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatScanDate(latestAnimalScan.createdAt)}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-slate-500">
                          Belum ada hasil scan AI untuk hewan ini — profil
                          hewan tetap dikirim ke dokter.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            /* Pilihan 2B: Hewan Tak Terdaftar */
            <div className="space-y-2.5">
              <p className="text-sm font-bold text-teal-dark">
                2. Pilih data riwayat scan yang ingin dilampirkan
              </p>

              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {/* Opsi Tanpa Data */}
                <button
                  type="button"
                  onClick={() => setUnregisteredChoice("none")}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
                    unregisteredChoice === "none"
                      ? "border-teal-base bg-teal-base/5"
                      : "border-border-hairline bg-white hover:border-slate-300"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <FileX2 className="h-4 w-4" />
                    </span>
                    <div>
                      <span className="block text-sm font-bold text-teal-dark">
                        Tanpa Data Scan
                      </span>
                      <span className="block text-xs text-slate-500">
                        Lanjut konsultasi tanpa melampirkan hasil scan
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      unregisteredChoice === "none"
                        ? "border-teal-base bg-teal-base text-white"
                        : "border-slate-300 bg-white"
                    )}
                  >
                    {unregisteredChoice === "none" && (
                      <Check className="h-3 w-3" />
                    )}
                  </span>
                </button>

                {/* Daftar Riwayat Scan Tak Terdaftar */}
                {unregisteredScans.map((scan) => {
                  const active = unregisteredChoice === scan.id;
                  return (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => setUnregisteredChoice(scan.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                        active
                          ? "border-teal-base bg-teal-base/5"
                          : "border-border-hairline bg-white hover:border-slate-300"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-teal-dark">
                            {scan.diagnosis.diseaseName}
                          </span>
                          <Badge variant={riskVariant(scan.diagnosis.riskLevel)}>
                            {scan.diagnosis.riskLevel} ·{" "}
                            {scan.diagnosis.confidence}%
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {scan.species ? `${scan.species} · ` : ""}
                          {formatScanDate(scan.createdAt)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          active
                            ? "border-teal-base bg-teal-base text-white"
                            : "border-slate-300 bg-white"
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}

                {unregisteredScans.length === 0 && (
                  <p className="rounded-xl border border-dashed border-border-hairline bg-surface-bg px-3.5 py-3 text-xs text-slate-500">
                    Belum ada riwayat scan untuk hewan tak terdaftar. Anda tetap
                    bisa melanjutkan dengan opsi{" "}
                    <span className="font-semibold text-teal-dark">
                      Tanpa Data Scan
                    </span>{" "}
                    dan mengisi keluhan di bawah.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Catatan / Keluhan Tambahan */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="consultation-notes"
                className="text-sm font-bold text-teal-dark"
              >
                Catatan keluhan tambahan{" "}
                <span className="font-normal text-slate-400">(opsional)</span>
              </label>
              <span className="text-[11px] tabular-nums text-slate-400">
                {extraNotes.length}/500
              </span>
            </div>
            <textarea
              id="consultation-notes"
              rows={3}
              maxLength={500}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Contoh: Nafsu makan menurun sejak kemarin sore, keluar air liur berlebih..."
              className="w-full resize-none rounded-xl border border-border-hairline bg-white px-3.5 py-2.5 text-sm text-teal-dark placeholder:text-slate-400 focus:border-teal-base focus:outline-none focus:ring-2 focus:ring-teal-base/20"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-border-hairline bg-slate-50/70 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            shape="rounded"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            shape="rounded"
            disabled={!canSubmit}
            leftIcon={
              isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : undefined
            }
          >
            {isSubmitting ? "Membuat sesi..." : "Lanjut ke Pembayaran"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
