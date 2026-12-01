"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { Button, Badge } from "@/components/ui";
import {
  Search,
  Bell,
  CheckCircle2,
  Scan,
  PlusCircle,
  MapPin,
  Stethoscope,
  Users,
  ArrowUpRight,
  Tag,
  Shield,
  Milk,
  Camera,
  ChevronDown,
  LogOut,
  Settings,
  Home,
  User,
  PawPrint,
  Calendar,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/Modal";
import { MobileNav } from "@/components/layout";

export default function DashboardPeternakPage() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedFilter, setSelectedFilter] = React.useState<"all" | "kambing" | "sapi">("all");
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = React.useState(false);

  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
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

  const displayName = user?.full_name ? user.full_name : "Pak Prabowo";

  const livestockList = [
    {
      id: "livestock-001",
      tagId: "KMB-001",
      statusLabel: "Sehat",
      statusVariant: "success" as const,
      category: "kambing" as const,
      name: "Si Bimo",
      breed: "Kambing Peranakan Etawa (Jantan)",
      age: "2.5 Tahun",
      weight: "74 Kg",
      weightLabel: "Bobot",
      iconType: "tag" as const,
      noteType: "Catatan Medis Terakhir",
      noteText:
        "Vaksinasi booster PMK selesai. Gejala mulut berbusa sembuh total pasca diet rumput basah.",
    },
    {
      id: "livestock-002",
      tagId: "SP-002",
      statusLabel: "Jadwal Vaksin",
      statusVariant: "warning" as const,
      category: "sapi" as const,
      name: "Si Loreng",
      breed: "Sapi Potong Limosin (Jantan)",
      age: "3.2 Tahun",
      weight: "650 Kg",
      weightLabel: "Bobot",
      iconType: "shield" as const,
      noteType: "Tenggat Waktu Medis",
      noteText:
        "Waktunya suntik vitamin B kompleks dan pemotongan kuku berkala esok hari.",
    },
    {
      id: "livestock-003",
      tagId: "SP-003",
      statusLabel: "Produksi Baik",
      statusVariant: "success" as const,
      category: "sapi" as const,
      name: "Si Manis",
      breed: "Sapi Friesian Holstein (Betina)",
      age: "4 Tahun",
      weight: "22 L/Hari",
      weightLabel: "Produksi",
      iconType: "milk" as const,
      noteType: "Catatan Medis Terakhir",
      noteText:
        "Hasil tes mastitis subklinis negatif. Kebutuhan kalsium konsentrat stabil.",
    },
  ];

  const filteredLivestock = livestockList.filter((item) => {
    const matchesCategory =
      selectedFilter === "all" || item.category === selectedFilter;
    const matchesQuery =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.tagId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.breed.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  const vitals = [
    { label: "Total Ternak", value: "12", note: "Terdaftar aktif", accent: "text-teal-dark" },
    { label: "Scan AI Bulan Ini", value: "48", note: "+6 minggu ini", accent: "text-teal-base" },
    { label: "Kondisi Sehat", value: "11", note: "91,6% kawanan", accent: "text-olive-dark" },
    { label: "Jadwal Vaksin", value: "1", note: "Jatuh tempo besok", accent: "text-coral-accent" },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#133539] flex flex-col font-body">
      {/* Top Command Header */}
      <header className="bg-[#f8fafc]/95 backdrop-blur-md border-b border-[#e2e8f0] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-teal-dark flex items-center justify-center text-teal-accent shadow-xs group-hover:bg-teal-base transition-colors">
              <PawPrint className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-xl font-bold tracking-tight text-teal-dark leading-none">
                AniMedix
              </span>
              <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400 font-semibold mt-0.5">
                Portal Peternak
              </span>
            </div>
          </Link>

          <div className="hidden md:flex flex-1 max-w-xl mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari data ternak (ID/Nama), riwayat obat, atau jadwal..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200/90 text-sm text-teal-dark placeholder:text-slate-400 focus:outline-none focus:border-teal-accent focus:ring-3 focus:ring-teal-accent/15 focus:bg-white transition-all"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              className="relative w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-teal-dark hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-coral-accent ring-2 ring-white" />
            </button>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2.5 bg-slate-50 hover:bg-teal-tint/60 border border-slate-200/80 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-teal-dark text-white flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <div className="flex items-center gap-1">
                    <span className="font-display font-bold text-xs text-teal-dark leading-tight">
                      {displayName}
                    </span>
                    <CheckCircle2 className="w-3 h-3 text-teal-accent shrink-0" />
                  </div>
                  <span className="text-[10px] text-slate-500 leading-tight">
                    Peternak Terverifikasi
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-2 z-50">
                  <div className="p-3 bg-slate-50 rounded-xl mb-1.5 text-xs border border-slate-100">
                    <p className="font-display font-bold text-teal-dark">{displayName}</p>
                    <p className="text-slate-500 truncate mt-0.5">{user?.email || "prabowo@gmail.com"}</p>
                  </div>
                  <div className="flex flex-col gap-0.5 text-sm font-medium text-slate-700">
                    <Link
                      href="/"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-teal-dark transition-colors"
                    >
                      <Home className="w-4 h-4 text-slate-400" />
                      <span>Beranda Utama</span>
                    </Link>
                    <Link
                      href="/profil"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-teal-dark transition-colors"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Profil Saya</span>
                    </Link>
                    <Link
                      href="/pengaturan"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-teal-dark transition-colors"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Pengaturan</span>
                    </Link>
                  </div>

                  <div className="pt-1.5 mt-1.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        setShowLogoutModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-semantic-error hover:bg-red-50 text-sm font-semibold transition-colors cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Clinical Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-12 flex flex-col gap-7 flex-1 w-full">
        {/* Top Greeting & Primary Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-teal-dark tracking-tight">
              Halo, {displayName}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Pantau kondisi kesehatan kawanan ternak, jadwal vaksin, dan riwayat pemeriksaan klinis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/ternak">
              <Button variant="outline" shape="rounded" size="md" leftIcon={<PlusCircle className="w-4 h-4 text-teal-base" />}>
                Kelola Ternak
              </Button>
            </Link>
            <Link href="/scan">
              <Button variant="primary" shape="rounded" size="md" leftIcon={<Scan className="w-4 h-4" />}>
                Scan Ternak Sekarang
              </Button>
            </Link>
          </div>
        </div>

        {/* Hairline 4-Column Herd Vitals Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200/90 rounded-2xl divide-y lg:divide-y-0 divide-x divide-slate-200 overflow-hidden shadow-2xs tabular-nums">
          {vitals.map((v) => (
            <div key={v.label} className="p-5 flex flex-col gap-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {v.label}
              </span>
              <span className={`font-display text-3xl font-bold tracking-tight ${v.accent}`}>
                {v.value}
              </span>
              <span className="text-xs text-slate-500">{v.note}</span>
            </div>
          ))}
        </section>

        {/* 2-Column Asymmetric Body: Herd Registry (8 cols) + Quick Dispatch Rail (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left 8 Cols: Herd Registry */}
          <section className="lg:col-span-8 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
            <div className="p-5 sm:p-6 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-teal-dark">
                  Daftar Kawanan Ternak
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menampilkan {filteredLivestock.length} dari {livestockList.length} ternak terpantau
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "kambing", label: "Kambing" },
                    { id: "sapi", label: "Sapi" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      selectedFilter === tab.id
                        ? "bg-white text-teal-dark shadow-2xs"
                        : "text-slate-500 hover:text-teal-dark"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200/80">
              {filteredLivestock.map((animal) => {
                const IconComp =
                  animal.iconType === "tag"
                    ? Tag
                    : animal.iconType === "shield"
                    ? Shield
                    : Milk;

                return (
                  <div
                    key={animal.id}
                    className="p-5 sm:p-6 hover:bg-slate-50/70 transition-colors flex flex-col gap-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-teal-tint/70 border border-teal-accent/25 text-teal-base flex items-center justify-center shrink-0">
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold bg-teal-dark text-white px-2 py-0.5 rounded-md tabular-nums">
                              {animal.tagId}
                            </span>
                            <h3 className="font-display font-bold text-base text-teal-dark">
                              {animal.name}
                            </h3>
                            <Badge variant={animal.statusVariant} size="sm" showDot>
                              {animal.statusLabel}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {animal.breed} • Usia {animal.age} • {animal.weightLabel}:{" "}
                            <span className="font-semibold text-teal-dark tabular-nums">
                              {animal.weight}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link href={`/ternak/${animal.tagId}`}>
                          <Button variant="outline" shape="rounded" size="sm">
                            Rekam Medis
                          </Button>
                        </Link>
                        <Link href="/scan">
                          <Button variant="teal" shape="rounded" size="sm" leftIcon={<Camera className="w-3.5 h-3.5" />}>
                            Scan
                          </Button>
                        </Link>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-2.5 text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-teal-dark mr-1.5">
                        {animal.noteType}:
                      </span>
                      {animal.noteText}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right 4 Cols: Clinical Services & Upcoming Schedule */}
          <aside className="lg:col-span-4 flex flex-col gap-6">
            {/* Quick Clinical Services */}
            <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
              <div className="px-5 py-4 border-b border-slate-200/80">
                <h2 className="font-display text-base font-bold text-teal-dark">
                  Layanan Cepat
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {[
                  {
                    title: "AI Camera Scan",
                    desc: "Deteksi gejala fisik ternak",
                    href: "/scan",
                    icon: Camera,
                    color: "text-teal-base bg-teal-tint",
                  },
                  {
                    title: "Tanya Dokter Hewan",
                    desc: "Konsultasi teks dokter SIP aktif",
                    href: "/dokter",
                    icon: Stethoscope,
                    color: "text-olive-dark bg-olive-wash",
                  },
                  {
                    title: "Klinik Terdekat",
                    desc: "Cari Puskeswan & dokter jaga",
                    href: "/klinik",
                    icon: MapPin,
                    color: "text-teal-base bg-teal-tint",
                  },
                  {
                    title: "Forum Komunitas",
                    desc: "Diskusi pakan & kandang",
                    href: "/komunitas",
                    icon: Users,
                    color: "text-coral-accent bg-orange-50",
                  },
                ].map((srv) => {
                  const Icon = srv.icon;
                  return (
                    <Link
                      key={srv.href}
                      href={srv.href}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50 transition-colors group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${srv.color}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-display font-bold text-sm text-teal-dark block">
                            {srv.title}
                          </span>
                          <span className="text-xs text-slate-500">{srv.desc}</span>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-teal-dark transition-colors shrink-0" />
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Upcoming Medical Reminder */}
            <div className="bg-[#133539] text-[#f8fafc] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-teal-accent">
                  <Calendar className="w-3.5 h-3.5" />
                  Pengingat Medis
                </span>
                <span className="font-mono text-xs text-amber-300">BESOK</span>
              </div>
              <h3 className="font-display font-bold text-base">
                Suntik Vitamin B Kompleks — Si Loreng (SP-002)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Jadwal pemeliharaan berkala dan pemotongan kuku. Hubungi dokter
                hewan jika memerlukan kunjungan kandang.
              </p>
              <Link href="/ternak/SP-002" className="block pt-1">
                <Button variant="teal" shape="rounded" size="sm" className="w-full">
                  Lihat Jadwal Lengkap
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      </main>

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
