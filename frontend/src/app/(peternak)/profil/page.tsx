"use client";

import * as React from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { useLivestockStore } from "@/store/useLivestockStore";
import { useScanStore } from "@/store/useScanStore";
import { useCommunityStore } from "@/store/useCommunityStore";
import { communityService } from "@/services/community";
import { authService } from "@/services/auth";
import { useMounted } from "@/hooks/useMounted";
import { StatCard, Button, Input, Modal, StatusModal } from "@/components/ui";
import { MapPin, User, Edit3, Camera, Stethoscope } from "lucide-react";
import { VetVerificationCard } from "@/components/dokter/VetVerificationCard";
import {
  VetVerificationStatus,
  doctorPortalService,
} from "@/services/doctorPortal";

export default function ProfilePage() {
  const mounted = useMounted();
  const { user, isLoggedIn, updateProfile, setUser } = useAuthStore();
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isLoggedIn) return;
    try {
      const updated = await authService.uploadAvatar(file);
      setUser(updated);
      setIsSuccessModalOpen(true);
    } catch {
      // Abaikan jika gagal
    }
  };
  const livestockCount = useLivestockStore((s) => s.livestock.length);
  const scanHistory = useScanStore((s) => s.history);
  const communityPosts = useCommunityStore((s) => s.posts);

  const [apiPostCount, setApiPostCount] = React.useState<number | null>(null);
  const [showDoctorVerification, setShowDoctorVerification] = React.useState(false);
  const [vetVerification, setVetVerification] = React.useState<VetVerificationStatus>({
    str_number: "",
    sip_number: "",
    verification_status: "pending",
    rejection_reason: "",
    revision_note: "",
    submitted_at: null,
    documents: [],
  });

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("daftar_dokter") === "1") {
        setShowDoctorVerification(true);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!mounted || !isLoggedIn || !user?.id) return;
    communityService
      .listPosts()
      .then((rows) => {
        setApiPostCount(
          rows.filter((p) => String(p.user) === String(user.id)).length
        );
      })
      .catch(() => {});
    doctorPortalService.getVerification().then((v) => {
      if (v) {
        setVetVerification(v);
        if (v.submitted_at || user?.role === "dokter") {
          setShowDoctorVerification(true);
        }
      }
    });
  }, [mounted, isLoggedIn, user?.id, user?.role]);

  const totalAnimals = mounted ? livestockCount : 0;
  const totalScans = mounted
    ? scanHistory.filter((s) => !user?.id || s.userId === user.id).length
    : 0;
  const localPostCount = mounted
    ? communityPosts.filter(
        (p) =>
          (user?.id && p.authorId === user.id) ||
          (user?.full_name && p.authorName === user.full_name)
      ).length
    : 0;
  const totalPosts =
    apiPostCount !== null ? Math.max(apiPostCount, localPostCount) : localPostCount;

  const fullName = user?.full_name || "Peternak";
  const email = user?.email || "-";
  const address = user?.address || "Lokasi belum diatur";
  const [bio, setBio] = React.useState(
    user?.bio || "Belum ada bio. Klik Ubah Profil untuk menambahkan informasi peternakan Anda."
  );

  React.useEffect(() => {
    if (user?.bio) setBio(user.bio);
  }, [user?.bio]);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
  const [editName, setEditName] = React.useState(fullName);
  const [editAddress, setEditAddress] = React.useState(address);
  const [editBio, setEditBio] = React.useState(bio);

  // Status Modal
  const [isSuccessModalOpen, setIsSuccessModalOpen] = React.useState(false);

  const handleOpenEdit = () => {
    setEditName(fullName);
    setEditAddress(address);
    setEditBio(bio);
    setIsEditModalOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBio(editBio);

    if (user) {
      await updateProfile({
        full_name: editName,
        address: editAddress,
        bio: editBio,
      });
    }

    setIsEditModalOpen(false);
    setIsSuccessModalOpen(true);
  };

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Page Title (Sesuai Wireframe Profile.png) */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl sm:text-5xl text-teal-dark tracking-tight">
          Profil
        </h1>
        <Button
          variant="outline"
          size="sm"
          onClick={handleOpenEdit}
          className="flex items-center gap-2 rounded-2xl border-slate-300 hover:border-teal-accent hover:text-teal-dark"
        >
          <Edit3 className="w-4 h-4" />
          <span>Ubah Profil</span>
        </Button>
      </div>

      {/* Main Profile Card (Sesuai Wireframe Profile.png) */}
      <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-10 lg:p-12 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col">
        {/* Top Section: Farmer Info + Big Avatar */}
        <div className="flex flex-col-reverse lg:flex-row items-center lg:items-start justify-between gap-8 lg:gap-12">
          {/* Left: Detail Profile Info */}
          <div className="flex flex-col flex-1 text-left">
            {/* Full Name */}
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl text-teal-dark tracking-tight leading-tight">
              {fullName}
            </h2>

            {/* Email Address */}
            <p className="text-sm sm:text-base font-body text-slate-500 font-semibold mt-1">
              {email}
            </p>

            {/* Bio Description (Sesuai Wireframe) */}
            <p className="text-xs sm:text-sm font-body text-slate-700 leading-relaxed mt-4 font-normal text-justify">
              “{bio}”
            </p>

            {/* Location & Extra Info */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 mt-6 pt-4 border-t border-slate-100 text-xs sm:text-sm font-body text-slate-600 font-semibold">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-teal-accent shrink-0" />
                <span>{address}</span>
              </div>
            </div>
          </div>

          {/* Right: Big Circular Gradient Avatar */}
          <div className="shrink-0 flex flex-col items-center justify-center gap-3">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <button
              type="button"
              onClick={() => isLoggedIn && avatarInputRef.current?.click()}
              title={isLoggedIn ? "Klik untuk ganti foto profil" : undefined}
              className="relative w-44 h-44 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-full overflow-hidden bg-gradient-to-br from-[#276452] via-[#35755b] to-[#688c3a] flex items-center justify-center text-white shadow-xl ring-8 ring-[#276452]/5 transition-transform hover:scale-105 duration-300 cursor-pointer group"
            >
              {user?.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32 stroke-[1.5]" />
              )}
              {isLoggedIn && (
                <span className="absolute inset-x-0 bottom-0 bg-black/45 py-2 text-xs font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Ganti Foto</span>
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Divider Line */}
        <div className="w-full h-px bg-slate-100 my-8 sm:my-10" />

        {/* Bottom Section: Statistik Akun (Sesuai Wireframe Profile.png) */}
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-xl sm:text-2xl text-teal-dark">
            Statistik Akun
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
            {/* Card 1: Animals Registered */}
            <StatCard
              label="TERNAK TERDAFTAR"
              value={`${totalAnimals} Ekor`}
              variant="teal"
            />

            {/* Card 2: Scans Done */}
            <StatCard
              label="SCAN DILAKUKAN"
              value={`${totalScans} Kali`}
              variant="olive"
            />

            {/* Card 3: Number of Posts */}
            <StatCard
              label="JUMLAH POST"
              value={`${totalPosts} Post`}
              variant="orange"
            />
          </div>
        </div>
      </div>

      {/* Ajakan Daftar sebagai Dokter & Bagian Verifikasi */}
      {!showDoctorVerification ? (
        <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-8 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eef7f8] text-teal-dark">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg text-teal-dark">
                Apakah Anda Dokter Hewan?
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Daftar sebagai dokter hewan di AniMedix dengan mengunggah STR, SIP, dan ijazah untuk diverifikasi admin.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => setShowDoctorVerification(true)}
            className="rounded-xl"
          >
            Daftar sebagai Dokter
          </Button>
        </div>
      ) : (
        <VetVerificationCard
          verification={vetVerification}
          onUpdated={(updated) => setVetVerification(updated)}
        />
      )}

      {/* Ubah Profil Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        className="max-w-lg text-left items-stretch"
      >
        <h2 className="font-display text-2xl text-teal-dark">
          Edit Profil Peternak
        </h2>
        <p className="text-xs text-slate-500 font-body mt-1 mb-4">
          Perbarui informasi publik dan kontak peternakan Anda.
        </p>

        <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
              Nama Lengkap
            </label>
            <Input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
              Alamat Peternakan
            </label>
            <Input
              type="text"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-teal-dark font-body uppercase tracking-wider mb-1.5">
              Deskripsi / Bio Peternak
            </label>
            <textarea
              rows={4}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-body text-teal-dark focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-accent transition-all resize-none"
              placeholder="Ceritakan pengalaman atau fokus ternak Anda..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 mt-4 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsEditModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Success Modal Feedback */}
      <StatusModal
        isOpen={isSuccessModalOpen}
        onClose={() => setIsSuccessModalOpen(false)}
        status="success"
        title="Profil Berhasil Diperbarui"
        description="Informasi profil publik Anda telah berhasil disimpan dan diperbarui."
        actionText="Selesai"
      />
    </div>
  );
}
