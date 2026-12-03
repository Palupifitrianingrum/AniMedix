"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Stethoscope,
  Users,
  MapPin,
  User,
  LayoutDashboard,
  Settings,
  LogOut,
  ShieldCheck,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/useAuthStore";
import { useMounted } from "@/hooks/useMounted";
import { ConfirmModal } from "@/components/ui/Modal";
import LogoMark from "@/components/layout/LogoMark";

const NAV_LINKS = [
  {
    label: "Tanya Dokter",
    href: "/dokter",
    match: ["/dokter", "/konsultasi"],
    icon: Stethoscope,
  },
  {
    label: "Komunitas",
    href: "/komunitas",
    match: ["/komunitas"],
    icon: Users,
  },
  {
    label: "Klinik Terdekat",
    href: "/klinik",
    match: ["/klinik"],
    icon: MapPin,
  },
  { label: "Blog Edukasi", href: "/blog", match: ["/blog"], icon: BookOpen },
];

export default function MarketingNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useMounted();
  const { isLoggedIn, user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [showLogout, setShowLogout] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const loggedIn = mounted && isLoggedIn;
  const firstName = user?.full_name?.split(" ")[0] || "Prabowo";

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  return (
    <>
      <div className="sticky top-0 z-40 px-3 sm:px-4 pt-3">
        <header className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2.5 rounded-2xl bg-teal-dark/95 backdrop-blur-md border border-white/10 px-4 py-3 shadow-[0_12px_32px_-12px_rgba(19,53,57,0.4)] lg:flex-nowrap lg:px-6">
          {/* Brand */}
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0"
            aria-label="AniMedix, ke beranda"
          >
            <LogoMark className="h-9 w-9" />
            <span className="font-display text-xl font-bold tracking-tight leading-none text-white">
              AniMedix
            </span>
          </Link>

          {/* Menu utama */}
          <nav
            aria-label="Menu utama"
            className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto lg:order-none lg:mx-auto lg:w-auto lg:gap-1.5"
          >
            {NAV_LINKS.map(({ label, href, match, icon: Icon }) => {
              const active = match.some((m) => pathname?.startsWith(m));
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 font-body text-sm font-semibold text-white/90 transition-colors",
                    active
                      ? "bg-teal-base text-white shadow-xs"
                      : "hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Icon
                    className="h-4 w-4 text-teal-accent stroke-[2]"
                    aria-hidden="true"
                  />
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Profil */}
          <div className="relative ml-auto shrink-0 lg:ml-0" ref={menuRef}>
            {loggedIn ? (
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 rounded-full bg-white py-1 pl-1.5 pr-4 font-body font-semibold text-sm text-teal-dark hover:bg-teal-tint transition-colors cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-dark text-white overflow-hidden">
                  {user?.avatar ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={user.avatar}
                      alt={firstName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <span className="hidden sm:inline">{firstName}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-xl px-3.5 py-2 font-body font-semibold text-sm text-white/90 hover:bg-white/10 hover:text-white transition-colors"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="rounded-xl bg-olive-base px-4 py-2 font-body font-semibold text-sm text-white hover:bg-olive-dark transition-colors shadow-xs"
                >
                  Daftar
                </Link>
              </div>
            )}

            {menuOpen && loggedIn && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xl">
                <div className="mb-1.5 rounded-xl bg-slate-50 p-3 text-xs border border-slate-100">
                  <p className="font-display font-bold text-sm text-teal-dark">
                    {user?.full_name || "Prabowo Subianto"}
                  </p>
                  <p className="truncate text-slate-500 mt-0.5">
                    {user?.email || "Peternak terverifikasi"}
                  </p>
                </div>
                <div className="flex flex-col gap-0.5 text-sm font-medium text-slate-700">
                  <Link
                    href="/dashboard"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50"
                  >
                    <LayoutDashboard className="h-4 w-4 text-teal-base" />{" "}
                    Dashboard Peternak
                  </Link>
                  <Link
                    href="/profil"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50"
                  >
                    <User className="h-4 w-4 text-slate-400" /> Profil Saya
                  </Link>
                  <Link
                    href="/pengaturan"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-400" /> Pengaturan
                  </Link>
                  {user?.role === "admin" && (
                    <Link
                      href="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-teal-base font-semibold hover:bg-teal-tint/60"
                    >
                      <ShieldCheck className="h-4 w-4 text-teal-base" /> Portal
                      Admin
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowLogout(true);
                    }}
                    className="mt-1 flex items-center gap-2 rounded-lg border-t border-slate-100 px-3 py-2 text-left text-semantic-error font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" /> Keluar
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>
      </div>

      <ConfirmModal
        isOpen={showLogout}
        onClose={() => setShowLogout(false)}
        onConfirm={handleLogout}
        title="Keluar dari akun AniMedix?"
        description="Anda harus masuk kembali untuk mengakses data hewan ternak dan riwayat konsultasi."
        confirmText="Keluar"
        cancelText="Batal"
        isDestructive
      />
    </>
  );
}
