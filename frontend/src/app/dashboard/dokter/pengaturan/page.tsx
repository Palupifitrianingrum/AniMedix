"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Lock, Sliders, Stethoscope, User } from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { doctorPortalService } from "@/services/doctorPortal";
import { useAuthStore } from "@/store/useAuthStore";
import { cn } from "@/lib/utils";
import { toast } from "@/components/dokter/DoctorToast";

type SettingsTab = "profil" | "praktik" | "keamanan" | "preferensi";

const SPECIALIZATIONS = [
  "Ruminansia",
  "Unggas",
  "Babi",
  "Akuakultur",
  "Hewan Kecil",
];

export default function DoctorSettingsPage() {
  const router = useRouter();
  const { logout } = useAuthStore();
  const { doctorProfile, updateLocalDoctorProfile } = useDoctorPortalStore();

  const [tab, setTab] = React.useState<SettingsTab>("profil");

  // Profil umum
  const [fullName, setFullName] = React.useState(doctorProfile.full_name);
  const [phone, setPhone] = React.useState(doctorProfile.phone);
  const [address, setAddress] = React.useState(doctorProfile.address);
  const [bio, setBio] = React.useState(doctorProfile.bio);
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);

  // Data praktik
  const [specialization, setSpecialization] = React.useState(
    doctorProfile.specialization || "Ruminansia"
  );
  const [city, setCity] = React.useState(doctorProfile.city);
  const [experienceYears, setExperienceYears] = React.useState(
    doctorProfile.experience_years !== null ? String(doctorProfile.experience_years) : ""
  );
  const [fee, setFee] = React.useState(
    doctorProfile.fee !== null ? String(doctorProfile.fee) : ""
  );

  // Keamanan
  const [oldPassword, setOldPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  // Preferensi
  const [notifyEmail, setNotifyEmail] = React.useState(true);
  const [notifyPush, setNotifyPush] = React.useState(true);
  const [language, setLanguage] = React.useState("id");

  React.useEffect(() => {
    setFullName(doctorProfile.full_name);
    setPhone(doctorProfile.phone);
    setAddress(doctorProfile.address);
    setBio(doctorProfile.bio);
    setSpecialization(doctorProfile.specialization || "Ruminansia");
    setCity(doctorProfile.city);
    setExperienceYears(
      doctorProfile.experience_years !== null ? String(doctorProfile.experience_years) : ""
    );
    setFee(doctorProfile.fee !== null ? String(doctorProfile.fee) : "");
  }, [doctorProfile]);

  React.useEffect(() => {
    void doctorPortalService.getPreferences().then((prefs) => {
      if (prefs) {
        setNotifyEmail(prefs.notify_email);
        setNotifyPush(prefs.notify_push);
        setLanguage(prefs.language || "id");
      }
    });
  }, []);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (avatarFile && avatarFile.size > 2 * 1024 * 1024) {
      toast("Ukuran avatar maksimal 2 MB");
      return;
    }
    try {
      await doctorPortalService.updateProfile({
        full_name: fullName,
        phone,
        address,
        bio,
        avatar: avatarFile || undefined,
      });
      updateLocalDoctorProfile({ full_name: fullName, phone, address, bio });
      toast("Profil umum berhasil disimpan");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menyimpan profil");
    }
  };

  const handleSavePractice = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedExp = experienceYears.trim() ? Number(experienceYears) : null;
    const parsedFee = fee.trim() ? Number(fee) : null;
    try {
      await doctorPortalService.updateProfile({
        specialization,
        city,
        experience_years: parsedExp,
        fee: parsedFee,
      });
      updateLocalDoctorProfile({
        specialization,
        city,
        experience_years: parsedExp,
        fee: parsedFee,
      });
      toast("Data praktik dokter berhasil disimpan");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menyimpan data praktik");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || newPassword.length < 8) {
      toast("Password baru minimal 8 karakter");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast("Konfirmasi password tidak cocok");
      return;
    }
    try {
      await doctorPortalService.changePassword(oldPassword, newPassword);
      toast("Password berhasil diubah. Silakan login kembali.");
      await logout();
      router.push("/login");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal mengubah password");
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await doctorPortalService.updatePreferences({
        notify_email: notifyEmail,
        notify_push: notifyPush,
        language,
      });
      toast("Preferensi notifikasi & bahasa disimpan");
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menyimpan preferensi");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
          Akun & Praktik Dokter
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-[28px]">
          Profil & Pengaturan
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "profil", label: "Profil Umum", icon: User },
            { id: "praktik", label: "Data Praktik", icon: Stethoscope },
            { id: "keamanan", label: "Keamanan", icon: Lock },
            { id: "preferensi", label: "Preferensi", icon: Sliders },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition cursor-pointer",
              tab === id
                ? "bg-teal-dark text-white"
                : "border border-border-hairline bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="rounded-2xl border border-border-hairline bg-white p-5 sm:p-6">
        {tab === "profil" && (
          <form onSubmit={handleSaveGeneral} className="max-w-2xl space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Nomor Telepon
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Alamat Praktik / Domisili
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Bio Dokter
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-border-hairline bg-[#f8fafc] p-3 text-sm outline-none focus:border-teal-accent focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Foto Profil / Avatar (Maks. 2 MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-teal-dark px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-primary cursor-pointer"
            >
              Simpan Profil Umum
            </button>
          </form>
        )}

        {tab === "praktik" && (
          <form onSubmit={handleSavePractice} className="max-w-2xl space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Spesialisasi Utama
                </label>
                <select
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm font-semibold outline-none focus:border-teal-accent"
                >
                  {SPECIALIZATIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Kota Praktik
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Pengalaman (Tahun)
                </label>
                <input
                  type="number"
                  min={0}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 font-mono text-sm outline-none focus:border-teal-accent focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tarif Konsultasi (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  placeholder="Kosongkan untuk tarif global"
                  className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 font-mono text-sm outline-none focus:border-teal-accent focus:bg-white"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Jika dikosongkan, sistem otomatis memakai tarif global yang ditetapkan admin.
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-teal-dark px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-primary cursor-pointer"
            >
              Simpan Data Praktik
            </button>
          </form>
        )}

        {tab === "keamanan" && (
          <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
            <p className="rounded-xl bg-[#fef3e2] p-3 text-xs text-[#7a2e0e]">
              Setelah password diubah, semua sesi login akan dicabut dan Anda akan diarahkan ulang ke halaman login.
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Password Saat Ini
              </label>
              <input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Password Baru
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Konfirmasi Password Baru
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm outline-none focus:border-teal-accent"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-teal-dark px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-primary cursor-pointer"
            >
              Ubah Password
            </button>
          </form>
        )}

        {tab === "preferensi" && (
          <form onSubmit={handleSavePreferences} className="max-w-md space-y-4 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-border-hairline bg-[#f8fafc] p-3.5 font-bold cursor-pointer">
              <span>Notifikasi Email</span>
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 accent-teal-primary"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-border-hairline bg-[#f8fafc] p-3.5 font-bold cursor-pointer">
              <span>Notifikasi Push</span>
              <input
                type="checkbox"
                checked={notifyPush}
                onChange={(e) => setNotifyPush(e.target.checked)}
                className="h-4 w-4 accent-teal-primary"
              />
            </label>
            <div>
              <label className="mb-1 block font-bold text-slate-700">Bahasa</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-hairline bg-[#f8fafc] px-3 text-sm font-semibold outline-none"
              >
                <option value="id">Bahasa Indonesia</option>
                <option value="en">English</option>
              </select>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-teal-dark px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-primary cursor-pointer"
            >
              Simpan Preferensi
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

