"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  ShieldCheck,
  Stethoscope,
  Activity,
  PawPrint,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button, Input, Modal, StatusModal } from "@/components/ui";
import {
  useLivestockStore,
  LIVESTOCK_SPECIES_OPTIONS,
  type LivestockSpecies,
} from "@/store/useLivestockStore";
import { useScanStore } from "@/store/useScanStore";
import { useAuthStore } from "@/store/useAuthStore";
import { confirmDialog } from "@/store/useConfirmStore";
import { toast } from "@/store/useToastStore";
import { livestockService, type BackendMedicalRecord } from "@/services/livestock";
import { useMounted } from "@/hooks/useMounted";

export default function AnimalDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || "KMB-001");
  const mounted = useMounted();
  const storeLivestock = useLivestockStore((s) => s.livestock);
  const updateLivestock = useLivestockStore((s) => s.updateLivestock);
  const deleteLivestock = useLivestockStore((s) => s.deleteLivestock);
  const scanHistory = useScanStore((s) => s.history);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const matchedAnimal = mounted
    ? storeLivestock.find((item) => item.id === id)
    : undefined;

  const animalScans = React.useMemo(
    () =>
      mounted
        ? scanHistory.filter(
            (s) =>
              s.animalId === id && (!currentUserId || s.userId === currentUserId)
          )
        : [],
    [mounted, scanHistory, id, currentUserId]
  );

  const speciesLabel = React.useMemo(() => {
    if (!matchedAnimal) return null;
    return (
      LIVESTOCK_SPECIES_OPTIONS.find((o) => o.value === matchedAnimal.category)
        ?.label || matchedAnimal.category
    );
  }, [matchedAnimal]);

  // Data ternak dinamis sesuai store atau fallback ID
  const isSapi = id.toUpperCase().includes("SP");
  const animal = matchedAnimal
    ? {
        name: matchedAnimal.name,
        tagId: matchedAnimal.tagId,
        breed: matchedAnimal.breed,
        category: `Kategori: ${speciesLabel}`,
        age: matchedAnimal.age,
        weight: `${matchedAnimal.weightLabel}: ${matchedAnimal.weight}`,
      }
    : {
        name: isSapi ? "Si Loreng" : "Si Bimo",
        tagId: id.toUpperCase().startsWith("ID:") ? id.toUpperCase() : `ID: ${id.toUpperCase()}`,
        breed: isSapi ? "Sapi Limosin" : "Kambing Etawa",
        category: isSapi
          ? "Kategori: Sapi / Kerbau"
          : "Kategori: Kambing / Domba",
        age: isSapi ? "3.0 Tahun" : "2.5 Tahun",
        weight: isSapi ? "Berat Badan: 650 kg" : "Berat Badan: 74 kg",
      };

  const [isPhotoModalOpen, setIsPhotoModalOpen] = React.useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = React.useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [editCategory, setEditCategory] = React.useState<LivestockSpecies>("sapi_kerbau");
  const [editBreed, setEditBreed] = React.useState("");
  const [editAge, setEditAge] = React.useState("");
  const [editHistory, setEditHistory] = React.useState("");
  const [medicalRecords, setMedicalRecords] = React.useState<BackendMedicalRecord[]>([]);
  const [selectedPhotoFile, setSelectedPhotoFile] = React.useState<File | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const fetchLivestock = useLivestockStore((s) => s.fetchLivestock);

  React.useEffect(() => {
    if (!mounted || !isLoggedIn || !id) return;
    livestockService
      .getMedicalRecords(id)
      .then(setMedicalRecords)
      .catch(() => {});
  }, [mounted, isLoggedIn, id]);

  const handleOpenEdit = () => {
    if (!matchedAnimal) return;
    setEditName(matchedAnimal.name);
    setEditCategory(matchedAnimal.category);
    setEditBreed(matchedAnimal.breed);
    setEditAge(matchedAnimal.age);
    setEditHistory(matchedAnimal.history);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAnimal || !editName.trim()) return;
    await updateLivestock(matchedAnimal.id, {
      name: editName.trim(),
      category: editCategory,
      breed: editBreed.trim(),
      age: editAge.trim(),
      history: editHistory.trim(),
    });
    setIsEditModalOpen(false);
    toast("Data ternak berhasil diperbarui");
  };

  const handleDeleteAnimal = async () => {
    if (!matchedAnimal) return;
    const ok = await confirmDialog({
      title: `Hapus ${matchedAnimal.name}?`,
      description: "Data hewan ternak beserta riwayatnya akan dihapus.",
      confirmText: "Hapus Ternak",
      isDestructive: true,
    });
    if (!ok) return;
    await deleteLivestock(matchedAnimal.id);
    toast("Data ternak dihapus");
    router.push("/ternak");
  };

  const handleSaveAnimalPhoto = async () => {
    if (selectedPhotoFile && isLoggedIn && matchedAnimal) {
      try {
        await livestockService.updatePhoto(matchedAnimal.id, selectedPhotoFile);
        await fetchLivestock();
      } catch {
        // Abaikan jika gagal
      }
    }
    setSelectedPhotoFile(null);
    setIsPhotoModalOpen(false);
    setIsSuccessModalOpen(true);
  };

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Header dengan tombol Kembali ke List Sesuai Wireframe */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl text-teal-dark tracking-tight">
            Daftar Ternak
          </h1>
          <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-1">
            Detail profil dan histori rekam medis hewan ternak
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {matchedAnimal && (
            <>
              <button
                type="button"
                onClick={handleOpenEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl border border-slate-300 hover:border-teal-accent hover:text-teal-dark bg-white font-body text-xs font-bold text-slate-700 transition-all cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-teal-base" />
                <span>Edit Data</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteAnimal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl border border-rose-200 hover:bg-rose-50 bg-white font-body text-xs font-bold text-rose-600 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </>
          )}
          <Link
            href="/ternak"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl border border-slate-300 hover:border-teal-accent hover:text-teal-dark bg-white font-body text-xs font-bold text-slate-700 transition-all shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke List</span>
          </Link>
        </div>
      </div>

      {/* Main Detail Container Card Sesuai Wireframe */}
      <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-10 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col gap-8">
        {/* Big Animal Pic Hero Box Sesuai Wireframe */}
        <div className="relative w-full rounded-2xl bg-gradient-to-br from-[#ebf5ea] via-[#e5f2e0] to-[#d6ebcf] border border-[#d2e8cb] p-8 sm:p-12 flex flex-col items-center justify-center text-center overflow-hidden">
          {/* Paw Icon Box di Tengah Sesuai Wireframe */}
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-teal-base mb-3">
            <PawPrint className="w-10 h-10 stroke-[1.8]" aria-hidden="true" />
          </div>

          <h3 className="font-display text-2xl sm:text-3xl text-teal-dark">
            Animal Pic
          </h3>
          <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-0.5">
            Foto resolusi tinggi kondisi fisik terkini hewan ternak
          </p>

          {/* Tombol Update Foto di Pojok Kanan Bawah Sesuai Wireframe */}
          <button
            type="button"
            onClick={() => setIsPhotoModalOpen(true)}
            className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 flex items-center gap-2 bg-white/95 hover:bg-white border border-slate-200/90 text-teal-dark text-xs font-body font-bold px-4 py-2 rounded-2xl shadow-sm transition-all cursor-pointer hover:border-teal-accent"
          >
            <Camera className="w-4 h-4 text-teal-base" />
            <span>Update Foto</span>
          </button>
        </div>

        {/* 3 Grid Box Metadata Ternak Sesuai Wireframe */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {/* Box 1: NAME / CODE */}
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-200/90 bg-slate-50/70 flex flex-col gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-body">
              NAME / CODE
            </span>
            <span className="font-display text-2xl text-teal-dark">
              {animal.name}
            </span>
            <span className="inline-block mt-1 text-xs font-bold text-teal-dark bg-teal-tint px-2.5 py-1 rounded-lg w-max font-body">
              {animal.tagId}
            </span>
          </div>

          {/* Box 2: JENIS */}
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-200/90 bg-slate-50/70 flex flex-col gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-body">
              JENIS
            </span>
            <span className="font-display text-2xl text-teal-dark">
              {animal.breed}
            </span>
            <span className="text-xs font-body font-semibold text-slate-500 mt-1">
              {animal.category}
            </span>
          </div>

          {/* Box 3: USIA */}
          <div className="p-5 sm:p-6 rounded-2xl border border-slate-200/90 bg-slate-50/70 flex flex-col gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 font-body">
              USIA
            </span>
            <span className="font-display text-2xl text-teal-dark">
              {animal.age}
            </span>
            <span className="text-xs font-body font-semibold text-slate-500 mt-1">
              {animal.weight}
            </span>
          </div>
        </div>

        {/* Section Rekam Medis / Riwayat Sesuai Wireframe */}
        <div className="pt-2 flex flex-col gap-4">
          <div className="flex items-center gap-2 text-teal-dark">
            <Activity className="w-6 h-6 text-teal-accent" />
            <h3 className="font-display text-2xl text-teal-dark">Riwayat</h3>
          </div>

          <div className="flex flex-col gap-3.5">
            {medicalRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white transition-all gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-teal-tint text-teal-dark flex items-center justify-center shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <h4 className="font-display text-base sm:text-lg text-teal-dark">
                      {rec.title || rec.disease_name || "Catatan Rekam Medis"}
                    </h4>
                    <p className="text-xs sm:text-sm font-body text-slate-600 mt-0.5">
                      {rec.notes}
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full font-body">
                    {rec.status}
                  </span>
                  <span className="text-[11px] text-slate-400 font-body font-semibold">
                    {new Date(rec.recorded_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </div>
            ))}

            {animalScans.map((scan) => (
              <div
                key={scan.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl border border-teal-accent/40 bg-teal-tint/20 transition-all gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-[#133539] text-[#21abb8] flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <h4 className="font-display text-base sm:text-lg text-teal-dark">
                      Scan AI: {scan.diagnosis.diseaseName}
                    </h4>
                    <p className="text-xs sm:text-sm font-body text-slate-600 mt-0.5">
                      {scan.diagnosis.summary}
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-dark bg-teal-tint px-2.5 py-1 rounded-full font-body">
                    Risiko {scan.diagnosis.riskLevel} • {scan.diagnosis.confidence}%
                  </span>
                  <span className="text-[11px] text-slate-400 font-body font-semibold">
                    {new Date(scan.createdAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </div>
            ))}

            {/* Record Item 1: Vaksinasi Lengkap PMK & Antraks */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl sm:rounded-2xl border border-slate-200/90 bg-white hover:border-teal-accent/50 transition-all gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-teal-tint text-teal-dark flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 stroke-[2]" />
                </div>
                <div className="flex flex-col">
                  <h4 className="font-display text-base sm:text-lg text-teal-dark">
                    Vaksinasi Lengkap PMK &amp; Antraks
                  </h4>
                  <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-0.5">
                    Diberikan oleh drh. Rahmat Santoso di Klinik Sehat Makmur Vet.
                  </p>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full font-body">
                  Terverifikasi
                </span>
                <span className="text-[11px] text-slate-400 font-body font-semibold">
                  14 Agustus 2026
                </span>
              </div>
            </div>

            {/* Record Item 2: Konsultasi Diare Ringan */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl sm:rounded-2xl border border-slate-200/90 bg-white hover:border-teal-accent/50 transition-all gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-olive-wash text-olive-dark flex items-center justify-center shrink-0">
                  <Stethoscope className="w-6 h-6 stroke-[2]" />
                </div>
                <div className="flex flex-col">
                  <h4 className="font-display text-base sm:text-lg text-teal-dark">
                    Konsultasi Diare Ringan
                  </h4>
                  <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-0.5">
                    Pemberian elektrolit dan penyesuaian ransum rumput gajah kering selama 3 hari.
                  </p>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#48631b] bg-[#edf4d6] px-2.5 py-1 rounded-full font-body">
                  Pulih Total
                </span>
                <span className="text-[11px] text-slate-400 font-body font-semibold">
                  22 Juli 2026
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Update Foto */}
      <Modal
        isOpen={isPhotoModalOpen}
        onClose={() => setIsPhotoModalOpen(false)}
        className="max-w-md text-left items-stretch"
      >
        <h2 className="font-display text-2xl text-teal-dark">
          Unggah Foto Hewan Ternak
        </h2>
        <p className="text-xs text-slate-500 font-body mt-1 mb-4">
          Pilih foto fisik terbaru untuk memperbarui rekam visual hewan ternak {animal.name}.
        </p>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => setSelectedPhotoFile(e.target.files?.[0] || null)}
        />
        <div
          onClick={() => photoInputRef.current?.click()}
          className="p-8 border-2 border-dashed border-slate-200 rounded-2xl text-center bg-slate-50/70 hover:bg-slate-50 transition-colors flex flex-col items-center gap-3 cursor-pointer"
        >
          <Camera className="w-8 h-8 text-slate-400" />
          <div>
            <p className="text-xs font-bold text-teal-dark font-body">
              {selectedPhotoFile ? selectedPhotoFile.name : "Klik untuk memilih foto"}
            </p>
            <p className="text-[11px] text-slate-400 font-body mt-1">
              JPG, PNG, atau WEBP hingga 5MB
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-4 pt-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsPhotoModalOpen(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSaveAnimalPhoto}
          >
            Simpan Foto
          </Button>
        </div>
      </Modal>

      {/* Modal Edit Data Ternak */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        className="max-w-lg text-left items-stretch"
      >
        <h2 className="font-display text-2xl text-teal-dark">
          Edit Data Ternak
        </h2>
        <p className="text-xs text-slate-500 font-body mt-1 mb-4">
          Perbarui informasi profil dan catatan medis {animal.name}.
        </p>

        <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Nama Panggilan
              </label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Kategori
              </label>
              <select
                value={editCategory}
                onChange={(e) =>
                  setEditCategory(e.target.value as LivestockSpecies)
                }
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-teal-dark focus:outline-none focus:ring-2 focus:ring-teal-accent"
              >
                {LIVESTOCK_SPECIES_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Ras / Jenis
              </label>
              <Input
                value={editBreed}
                onChange={(e) => setEditBreed(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Usia
              </label>
              <Input
                value={editAge}
                onChange={(e) => setEditAge(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Catatan Medis
            </label>
            <textarea
              rows={3}
              value={editHistory}
              onChange={(e) => setEditHistory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-teal-dark focus:outline-none focus:ring-2 focus:ring-teal-accent"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsEditModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="teal">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Modal Sukses */}
      <StatusModal
        isOpen={isSuccessModalOpen}
        onClose={() => setIsSuccessModalOpen(false)}
        status="success"
        title="Foto Berhasil Diperbarui"
        description={`Foto fisik terkini untuk hewan ternak ${animal.name} telah berhasil diunggah.`}
        actionText="Selesai"
      />
    </div>
  );
}
