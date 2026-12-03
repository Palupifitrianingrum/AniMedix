"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { useLivestockStore } from "@/store/useLivestockStore";
import { useMounted } from "@/hooks/useMounted";
import { notificationsService, type BackendNotification } from "@/services/notifications";
import {
  Search,
  Bell,
  Scan,
  PlusCircle,
  MapPin,
  Stethoscope,
  Users,
  ArrowUpRight,
  Camera,
  ChevronDown,
  LogOut,
  Settings,
  Home,
  User,
  Calendar,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/Modal";
import { Footer, MobileNav } from "@/components/layout";
import { RoleGuard } from "@/components/auth/RoleGuard";

export default function DashboardPeternakPage() {
  return (
    <RoleGuard allowedRoles={["peternak"]}>
      <DashboardPeternakContent />
    </RoleGuard>
  );
}

function DashboardPeternakContent() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<BackendNotification[]>([]);

  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const notifRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setShowLogoutModal(false);
    await logout();
    router.push("/login");
  };

  const displayName = user?.full_name ? user.full_name : "Peternak";

  const mounted = useMounted();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const storeLivestock = useLivestockStore((s) => s.livestock);
  const fetchLivestock = useLivestockStore((s) => s.fetchLivestock);
  const livestockList = mounted ? storeLivestock : storeLivestock.slice(0, 3);

  React.useEffect(() => {
    if (!mounted || !isLoggedIn) return;
    const refresh = () => {
      fetchLivestock();
      notificationsService
        .list()
        .then(setNotifications)
        .catch(() => {});
    };
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [mounted, isLoggedIn, fetchLivestock]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    try {
      await notificationsService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Abaikan jika gagal
    }
  };

  const filteredLivestock = livestockList.filter((item) => {
    return (
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.breed.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#133539] flex flex-col font-body">
      {/* 1. Dark Green Top Header + White Hero Band */}
      <div className="bg-white text-[#133539] border-b border-[#e2e8f0]">
        <header className="w-full bg-[#133539] text-[#f8fafc] px-6 sm:px-10 lg:px-14 h-20 flex items-center justify-between gap-4 border-b border-white/10">
          <Link href="/" className="flex items-baseline gap-3 shrink-0">
            <span className="font-[family-name:var(--font-editorial)] uppercase text-3xl sm:text-4xl tracking-[-0.02em] leading-none text-[#f8fafc]">
              AniMedix
            </span>
          </Link>

          <div className="hidden md:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-[#cbd5e1]/60 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari ID, nama ternak, atau ras..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-10 pr-4 rounded-full bg-white/10 border border-white/15 text-sm text-[#f8fafc] placeholder:text-[#cbd5e1]/60 focus:outline-none focus:border-[#21abb8] focus:bg-white/15 transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#f8fafc] hover:bg-white/20 transition-colors cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#eb792b]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-[#e2e8f0] p-3 z-50 text-[#133539]">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="font-display font-medium text-sm">Notifikasi</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-teal-base hover:text-teal-dark cursor-pointer"
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  {notifications.length > 0 ? (
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs border ${
                            n.is_read
                              ? "bg-white border-slate-100 text-slate-500"
                              : "bg-[#f0fdfa] border-[#21abb8]/25 text-[#133539]"
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 leading-relaxed">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-slate-400">
                      Belum ada notifikasi.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-[#f8fafc] text-[#133539] flex items-center justify-center">
                  <User className="w-3.5 h-3.5" />
                </div>
                <span className="hidden sm:inline font-body font-medium text-xs text-[#f8fafc]">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#cbd5e1]" />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-[#e2e8f0] p-2 z-50 text-[#133539]">
                  <div className="p-3 bg-[#f0fdfa] rounded-xl mb-1.5 text-xs border border-[#e2e8f0]">
                    <p className="font-display font-medium text-[#133539]">{displayName}</p>
                    <p className="text-[#475569] truncate mt-0.5">{user?.email || "-"}</p>
                  </div>
                  <div className="flex flex-col gap-0.5 text-sm font-medium text-[#334155]">
                    <Link
                      href="/"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                    >
                      <Home className="w-4 h-4 text-[#64748b]" />
                      <span>Beranda Utama</span>
                    </Link>
                    <Link
                      href="/profil"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                    >
                      <User className="w-4 h-4 text-[#64748b]" />
                      <span>Profil Saya</span>
                    </Link>
                    <Link
                      href="/pengaturan"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                    >
                      <Settings className="w-4 h-4 text-[#64748b]" />
                      <span>Pengaturan</span>
                    </Link>
                  </div>

                  <div className="pt-1.5 mt-1.5 border-t border-[#e2e8f0]">
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        setShowLogoutModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-semantic-error hover:bg-red-50 text-sm font-medium transition-colors cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Editorial Hero Summary */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <h1 className="font-display text-3xl sm:text-5xl font-normal tracking-[-0.03em] leading-[1.08] text-[#133539]">
              Halo, {displayName}
            </h1>
            <p className="font-body text-sm sm:text-base text-[#475569] leading-relaxed">
              Pantau kondisi kesehatan kawanan ternak, jadwal vaksinasi, dan
              riwayat pemeriksaan klinis Anda dalam satu tempat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/scan"
              className="inline-flex items-center gap-2 rounded-full bg-olive-base hover:bg-olive-dark text-white px-6 py-3 text-sm font-medium transition-colors"
            >
              <Scan className="w-4 h-4" />
              <span>Scan Ternak Sekarang</span>
            </Link>
            <Link
              href="/ternak"
              className="inline-flex items-center gap-2 rounded-full bg-white border border-[#cbd5e1] text-[#133539] hover:bg-[#f8fafc] px-6 py-3 text-sm font-medium transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Kelola Ternak</span>
            </Link>
          </div>
        </section>
      </div>

      {/* 2. Clean Light Workspace Band: Herd Registry + Quick Services */}
      <main className="bg-[#f8fafc] py-12 pb-24 lg:pb-16 flex-1">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 8 Cols: Hairline Herd Registry */}
          <section className="lg:col-span-8 bg-[#f8fafc] border border-[#cbd5e1] rounded-2xl overflow-hidden">
            <div className="p-6 border-b border-[#e2e8f0] bg-white">
              <h2 className="font-display text-xl sm:text-2xl font-normal tracking-[-0.02em] text-[#133539]">
                Daftar Kawanan Ternak
              </h2>
              <p className="text-xs text-[#64748b] mt-0.5">
                Menampilkan {filteredLivestock.length} dari {livestockList.length} ternak terpantau
              </p>
            </div>

            <div className="divide-y divide-[#e2e8f0] bg-white">
              {filteredLivestock.map((animal) => {
                return (
                  <div
                    key={animal.id}
                    className="p-6 hover:bg-[#f8fafc] transition-colors flex flex-col gap-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-medium bg-[#133539] text-[#f8fafc] px-2.5 py-0.5 rounded-full tabular-nums">
                              {animal.tagId}
                            </span>
                            <h3 className="font-display font-medium text-lg text-[#133539]">
                              {animal.name}
                            </h3>
                          </div>
                          <p className="text-xs text-[#475569] mt-1">
                            {animal.breed} • Usia {animal.age}
                            {animal.weight && animal.weight !== "-" && (
                              <>
                                {" "}• {animal.weightLabel}:{" "}
                                <span className="font-medium text-[#133539] tabular-nums">
                                  {animal.weight}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/ternak/${animal.id}`}
                          className="rounded-full border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#133539] px-4 py-1.5 text-xs font-medium transition-colors"
                        >
                          Rekam Medis
                        </Link>
                        <Link
                          href={`/scan?ternakId=${encodeURIComponent(animal.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1f646b] hover:bg-[#133539] text-white px-4 py-1.5 text-xs font-medium transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Scan</span>
                        </Link>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f8fafc] border border-[#e2e8f0] px-4 py-3 text-xs text-[#475569] leading-relaxed">
                      <span className="font-medium text-[#133539] mr-1.5">
                        {animal.noteType}:
                      </span>
                      {animal.history}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right 4 Cols: Hairline Quick Services + Dark Medical Reminder */}
          <aside className="lg:col-span-4 flex flex-col gap-6">
            <div className="bg-white border border-[#cbd5e1] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#e2e8f0]">
                <h2 className="font-display text-lg font-medium text-[#133539]">
                  Layanan Cepat
                </h2>
              </div>
              <div className="divide-y divide-[#e2e8f0]">
                {[
                  {
                    title: "AI Camera Scan",
                    desc: "Deteksi gejala fisik ternak",
                    href: "/scan",
                    icon: Camera,
                  },
                  {
                    title: "Tanya Dokter Hewan",
                    desc: "Konsultasi teks dokter SIP aktif",
                    href: "/dokter",
                    icon: Stethoscope,
                  },
                  {
                    title: "Klinik Terdekat",
                    desc: "Cari Puskeswan & dokter jaga",
                    href: "/klinik",
                    icon: MapPin,
                  },
                  {
                    title: "Forum Komunitas",
                    desc: "Diskusi pakan & kandang",
                    href: "/komunitas",
                    icon: Users,
                  },
                ].map((srv) => {
                  const Icon = srv.icon;
                  return (
                    <Link
                      key={srv.href}
                      href={srv.href}
                      className="flex items-center justify-between gap-3 px-6 py-4 hover:bg-[#f8fafc] transition-colors group"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-[#1f646b] shrink-0" />
                        <div>
                          <span className="font-display font-medium text-sm text-[#133539] block">
                            {srv.title}
                          </span>
                          <span className="text-xs text-[#64748b]">{srv.desc}</span>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#64748b] group-hover:text-[#133539] transition-colors shrink-0" />
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Upcoming Medical Reminder / Latest Notification */}
            {(() => {
              const latestNotif = notifications[0];
              return (
                <div className="bg-[#133539] text-[#f8fafc] rounded-2xl p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#21abb8]">
                      <Calendar className="w-3.5 h-3.5" />
                      {latestNotif ? "Pemberitahuan Terbaru" : "Pemantauan Kesehatan"}
                    </span>
                    <span className="font-mono text-xs text-amber-300">
                      {latestNotif ? (latestNotif.is_read ? "TERBARU" : "BARU") : "AKTIF"}
                    </span>
                  </div>
                  <h3 className="font-display font-normal text-xl tracking-tight leading-snug">
                    {latestNotif
                      ? latestNotif.title
                      : "Belum ada peringatan medis baru"}
                  </h3>
                  <p className="text-xs text-[#cbd5e1] leading-relaxed">
                    {latestNotif
                      ? latestNotif.message
                      : "Lakukan pemeriksaan AI secara berkala atau konsultasikan kondisi ternak Anda dengan dokter hewan mitra."}
                  </p>
                  <Link
                    href={latestNotif ? "/riwayat" : "/scan"}
                    className="mt-2 inline-flex w-full items-center justify-center rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-5 py-2.5 text-xs font-medium transition-colors"
                  >
                    {latestNotif ? "Lihat Riwayat Pemeriksaan" : "Mulai Scan Ternak"}
                  </Link>
                </div>
              );
            })()}
          </aside>
        </div>
      </main>

      <Footer />
      <MobileNav />

      <ConfirmModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
        title="Keluar dari akun AniMedix?"
        description="Anda harus masuk kembali untuk mengakses data hewan ternak dan riwayat konsultasi."
        confirmText="Keluar"
        cancelText="Batal"
        isDestructive={true}
      />
    </div>
  );
}
