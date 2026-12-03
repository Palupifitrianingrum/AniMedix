"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Tag, Search, ArrowRight, ShieldCheck, Heart } from "lucide-react";
import { Button, Input, Modal, StatusModal } from "@/components/ui";
import {
  useLivestockStore,
  LIVESTOCK_SPECIES_OPTIONS,
  type LivestockRecord,
  type LivestockSpecies,
} from "@/store/useLivestockStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useMounted } from "@/hooks/useMounted";

export default function AnimalListPage() {
  const mounted = useMounted();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const storeLivestock = useLivestockStore((s) => s.livestock);
  const fetchLivestock = useLivestockStore((s) => s.fetchLivestock);
  const createLivestock = useLivestockStore((s) => s.createLivestock);
  const addLivestock = useLivestockStore((s) => s.addLivestock);
  const livestockList = mounted ? storeLivestock : storeLivestock.slice(0, 3);

  React.useEffect(() => {
    if (!mounted || !isLoggedIn) return;
    fetchLivestock();
    const timer = setInterval(() => {
      if (!document.hidden) fetchLivestock();
    }, 5000);
    return () => clearInterval(timer);
  }, [mounted, isLoggedIn, fetchLivestock]);

  const [search, setSearch] = React.useState("");
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = React.useState(false);

  // Form Tambah Hewan
  const [newTagId, setNewTagId] = React.useState("");
  const [newName, setNewName] = React.useState("");
  const [newBreed, setNewBreed] = React.useState("");
  const [newAge, setNewAge] = React.useState("");
  const [newWeight, setNewWeight] = React.useState("");
  const [newHistory, setNewHistory] = React.useState("");
  const [newCategory, setNewCategory] = React.useState<LivestockSpecies>("sapi_kerbau");

  const filteredList = livestockList.filter((item) => {
    return (
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.tagId.toLowerCase().includes(search.toLowerCase()) ||
      item.breed.toLowerCase().includes(search.toLowerCase())
    );
  });

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newTagId) return;

    const cleanId = newTagId.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase() || `TRN-${Date.now()}`;

    if (isLoggedIn) {
      const created = await createLivestock({
        tag_id: cleanId,
        name_or_code: newName,
        species: newCategory,
        breed: newBreed || "Ras Unggul",
        age_group: newAge ? `${newAge} Tahun` : "1.5 Tahun",
        weight: newWeight.trim() || undefined,
        history: newHistory || "Pemeriksaan berkala awal ternak baru terdaftar.",
      });
      if (created) {
        setIsAddModalOpen(false);
        setIsSuccessModalOpen(true);
        setNewTagId("");
        setNewName("");
        setNewBreed("");
        setNewAge("");
        setNewHistory("");
        return;
      }
    }

    const newItem: LivestockRecord = {
      id: cleanId,
      tagId: `ID: ${cleanId}`,
      name: newName,
      breed: newBreed || "Ras Unggul",
      age: newAge ? `${newAge} Tahun` : "1.5 Tahun",
      weight: newWeight.trim() || "-",
      weightLabel: "Bobot",
      history: newHistory || "Pemeriksaan berkala awal ternak baru terdaftar.",
      noteType: "Catatan Medis Terakhir",
      statusLabel: "Sehat",
      statusVariant: "success",
      category: newCategory,
      themeColor: newCategory === "sapi_kerbau" || newCategory === "babi" ? "olive" : "teal",
      bgGradient:
        newCategory === "sapi_kerbau" || newCategory === "babi"
          ? "from-[#e4ded0] to-[#d6cbb8]"
          : "from-[#cadbd7] to-[#b7cbc7]",
      iconType: newCategory === "sapi_kerbau" || newCategory === "babi" ? "shield" : "tag",
    };

    addLivestock(newItem);
    setIsAddModalOpen(false);
    setIsSuccessModalOpen(true);

    // Reset Form
    setNewTagId("");
    setNewName("");
    setNewBreed("");
    setNewAge("");
    setNewHistory("");
  };

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Header Sesuai Wireframe Daftar Ternak.png */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl text-teal-dark tracking-tight">
            Daftar Ternak
          </h1>
          <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-1">
            Daftar hewan ternak yang terdaftar dalam pantauan kesehatan
          </p>
        </div>

        {/* Tombol Tambah Hewan (Add) */}
        <Button
          type="button"
          variant="primary"
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-2 bg-[#84a34b] hover:bg-[#72913b] text-white px-5 py-2.5 rounded-2xl shadow-sm text-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Tambah Hewan</span>
        </Button>
      </div>

      {/* Main Container Card Sesuai Wireframe */}
      <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-8 lg:p-10 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col gap-6">
        {/* Search Bar */}
        <div className="flex justify-end">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari ID atau nama..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-body text-teal-dark placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-accent focus:bg-white transition-all"
            />
          </div>
        </div>

        {/* Grid 2 Kolom Kartu Ternak Sesuai Wireframe */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredList.map((item, index) => (
            <Link
              key={`${item.id}-${index}`}
              href={`/ternak/${item.id}`}
              className="group block rounded-2xl border border-slate-200/90 bg-white hover:border-teal-accent/60 hover:shadow-lg transition-all duration-200 overflow-hidden"
            >
              {/* Gambar / Hero Card Placeholder dengan Tag ID Sesuai Wireframe */}
              <div
                className={`relative w-full h-44 sm:h-52 overflow-hidden bg-gradient-to-br ${item.bgGradient} flex items-center justify-center`}
              >
                {/* Badge Tag ID di Pojok Kiri Atas */}
                <span className="absolute top-4 left-4 z-10 text-[11px] font-bold tracking-wider px-3 py-1 rounded-md uppercase font-body text-white shadow-xs bg-[#2e5954]">
                  {item.tagId}
                </span>

                {item.photoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={item.photoUrl}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  /* Tag Icon di Tengah Placeholder Sesuai Wireframe */
                  <div className="w-14 h-14 rounded-2xl bg-white/40 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                    <Tag
                      className={`w-8 h-8 stroke-[1.8] ${
                        item.themeColor === "olive"
                          ? "text-[#6c873a]"
                          : "text-[#2e5954]"
                      }`}
                    />
                  </div>
                )}
              </div>

              {/* Detail Info Bawah Sesuai Wireframe */}
              <div className="p-5 sm:p-6 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl text-teal-dark group-hover:text-teal-base transition-colors">
                    {item.name}
                  </h3>
                  <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-teal-accent group-hover:translate-x-1 transition-all" />
                </div>

                <div className="flex items-center justify-between text-xs sm:text-sm font-body text-slate-600 font-semibold">
                  <span>Jenis: {item.breed}</span>
                  <span>Usia: {item.age}</span>
                </div>

                {/* Box Riwayat Berlatar Tipis Sesuai Wireframe */}
                <div className="mt-1 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs font-body text-slate-600 font-medium leading-relaxed">
                  <span className="font-bold text-[#688a2c]">Riwayat:</span>{" "}
                  {item.history}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Modal Tambah Hewan Ternak */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        className="max-w-lg text-left items-stretch"
      >
        <h2 className="font-display text-2xl text-teal-dark">
          Tambah Hewan Ternak Baru
        </h2>
        <p className="text-xs text-slate-500 font-body mt-1 mb-4">
          Daftarkan hewan ternak ke sistem monitoring kesehatan AniMedix.
        </p>

        <form onSubmit={handleAddSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
                Tag ID / Eartag
              </label>
              <Input
                type="text"
                placeholder="Contoh: SP-004"
                value={newTagId}
                onChange={(e) => setNewTagId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
                Nama Panggilan
              </label>
              <Input
                type="text"
                placeholder="Contoh: Si Loreng"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
                Kategori
              </label>
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as LivestockSpecies)
                }
                className="w-full h-11 px-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-body text-teal-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-accent transition-all"
              >
                {LIVESTOCK_SPECIES_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
                Usia (Tahun)
              </label>
              <Input
                type="text"
                placeholder="Contoh: 2.5"
                value={newAge}
                onChange={(e) => setNewAge(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Bobot (Opsional)
            </label>
            <Input
              type="text"
              placeholder="Contoh: 450 Kg"
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
              Jenis / Ras Ternak
            </label>
            <Input
              type="text"
              placeholder="Contoh: Limosin Jantan / Etawa Betina"
              value={newBreed}
              onChange={(e) => setNewBreed(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
              Riwayat Kesehatan Awal
            </label>
            <textarea
              rows={3}
              placeholder="Catatan riwayat vaksinasi atau kondisi fisik..."
              value={newHistory}
              onChange={(e) => setNewHistory(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-body text-teal-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-accent transition-all resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 mt-3 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAddModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Data Ternak
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Modal Sukses */}
      <StatusModal
        isOpen={isSuccessModalOpen}
        onClose={() => setIsSuccessModalOpen(false)}
        status="success"
        title="Hewan Ternak Berhasil Didaftarkan"
        description="Data hewan ternak telah tersimpan ke dalam sistem pantauan kesehatan AniMedix."
        actionText="Selesai"
      />
    </div>
  );
}
