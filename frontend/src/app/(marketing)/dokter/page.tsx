"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, SearchX } from "lucide-react";
import { Button, DoctorCard, PageHeader, Select } from "@/components/ui";
import {
  ConsultationSetupModal,
  type ConsultationSetupSubmit,
} from "@/components/dokter/ConsultationSetupModal";
import { DOCTOR_FILTERS, type Doctor } from "@/data/doctors";
import { vetsService } from "@/services/vets";
import { consultationsService } from "@/services/consultations";
import { getAccessToken } from "@/lib/api";
import { useConsultationStore } from "@/store/useConsultationStore";

/* Tanya Dokter.png - katalog & filter dokter hewan */

type SortKey = "rating" | "price";

const ALL = "all";

export default function TanyaDokterPage() {
  const router = useRouter();
  const selectDoctor = useConsultationStore((s) => s.selectDoctor);
  const setBackendSession = useConsultationStore((s) => s.setBackendSession);

  const [allDoctors, setAllDoctors] = React.useState<Doctor[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [spec, setSpec] = React.useState(ALL);
  const [animal, setAnimal] = React.useState(ALL);
  const [part, setPart] = React.useState(ALL);
  const [sort, setSort] = React.useState<SortKey>("rating");
  const [pendingDoctor, setPendingDoctor] = React.useState<Doctor | null>(null);
  const [isCreating, setIsCreating] = React.useState(false);

  React.useEffect(() => {
    const loadVets = () => {
      vetsService
        .list()
        .then((rows) => setAllDoctors(rows))
        .catch(() => setAllDoctors([]))
        .finally(() => setLoading(false));
    };
    loadVets();
    const timer = setInterval(() => {
      if (!document.hidden) loadVets();
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const doctors = React.useMemo(() => {
    const rows = allDoctors.filter(
      (d) =>
        (spec === ALL || d.specialization === spec) &&
        (animal === ALL || d.animals.includes(animal)) &&
        (part === ALL || d.bodyParts.includes(part))
    );
    return [...rows].sort((a, b) => {
      if (sort === "price") return a.fee - b.fee || b.rating - a.rating;
      return b.rating - a.rating;
    });
  }, [allDoctors, spec, animal, part, sort]);

  const resetFilter = () => {
    setSpec(ALL);
    setAnimal(ALL);
    setPart(ALL);
    setSort("rating");
  };

  const handleConsult = (id: string) => {
    const doctor = allDoctors.find((d) => d.id === id);
    if (!doctor || !doctor.isOnline) return;
    setPendingDoctor(doctor);
  };

  const handleConfirmConsult = async (payload: ConsultationSetupSubmit) => {
    if (!pendingDoctor) return;
    setIsCreating(true);
    const orderId = selectDoctor(pendingDoctor, payload.context);
    if (getAccessToken()) {
      try {
        const created = await consultationsService.create({
          vet: pendingDoctor.id,
          animal: payload.animalId,
          scan: payload.scanId,
          notes: payload.notes,
        });
        let qrisUrl: string | null = created.payment?.qris_url ?? null;
        try {
          const pay = await consultationsService.pay(created.id);
          qrisUrl = pay.qris_url || qrisUrl;
        } catch {
          // Abaikan jika Midtrans sandbox belum dikonfigurasi
        }
        setBackendSession(created.id, qrisUrl);
      } catch {
        // Fallback ke sesi lokal jika backend/dokter belum ada di DB
      }
    }
    setIsCreating(false);
    setPendingDoctor(null);
    router.push(`/konsultasi/bayar/${orderId}`);
  };

  return (
    <>
      <PageHeader
        title="Tanya Dokter"
        description="Konsultasikan keluhan hewan Anda dengan dokter hewan berpengalaman"
      />

      {/* Filter */}
      <form
        aria-label="Filter dokter"
        onSubmit={(e) => e.preventDefault()}
        className="mb-6 grid grid-cols-1 items-end gap-4 rounded-2xl border border-border-hairline bg-white p-6 shadow-[0_4px_20px_-2px_rgba(19,53,57,0.05)] sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
      >
        <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
          Spesialisasi
          <Select
            value={spec}
            onChange={(e) => setSpec(e.target.value)}
            options={[{ value: ALL, label: "Semua Spesialis" }, ...DOCTOR_FILTERS.specializations]}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
          Jenis Hewan
          <Select
            value={animal}
            onChange={(e) => setAnimal(e.target.value)}
            options={[{ value: ALL, label: "Semua Hewan" }, ...DOCTOR_FILTERS.animals]}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
          Bagian Tubuh
          <Select
            value={part}
            onChange={(e) => setPart(e.target.value)}
            options={[{ value: ALL, label: "Semua Bagian" }, ...DOCTOR_FILTERS.bodyParts]}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
          Urutkan
          <Select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            options={[
              { value: "rating", label: "Rating Tertinggi" },
              { value: "price", label: "Harga Terendah" },
            ]}
          />
        </label>
        <Button type="submit" variant="teal" shape="rounded" className="h-11" leftIcon={<Search className="h-4 w-4" />}>
          Cari Dokter
        </Button>
      </form>

      <p aria-live="polite" className="mb-4 px-1 text-sm font-bold text-slate-500">
        {loading ? "Memuat daftar dokter..." : doctors.length ? `${doctors.length} dokter ditemukan` : ""}
      </p>

      {loading ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-border-hairline bg-white/70"
            />
          ))}
        </div>
      ) : doctors.length ? (
        <div className="flex flex-col gap-4">
          {doctors.map((d) => (
            <DoctorCard
              key={d.id}
              id={d.id}
              name={d.name}
              specialization={"Spesialis " + d.specialization}
              rating={d.rating}
              experienceYears={d.experienceYears}
              consultationCount={d.consultationCount}
              fee={d.fee}
              isOnline={d.isOnline}
              colorPreset={d.senior ? "olive" : "neutral"}
              onConsult={handleConsult}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border-hairline bg-surface-bg px-6 py-14 text-center">
          <SearchX className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <h3 className="font-display text-2xl text-teal-dark">Belum ada dokter yang cocok</h3>
          <p className="text-slate-500">Coba ubah spesialisasi, jenis hewan, atau bagian tubuh.</p>
          <Button variant="outline" shape="rounded" size="sm" onClick={resetFilter}>
            Reset filter
          </Button>
        </div>
      )}

      <ConsultationSetupModal
        doctor={pendingDoctor}
        isOpen={pendingDoctor !== null}
        isSubmitting={isCreating}
        onClose={() => setPendingDoctor(null)}
        onConfirm={handleConfirmConsult}
      />
    </>
  );
}
