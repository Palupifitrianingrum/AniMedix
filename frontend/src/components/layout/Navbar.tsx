"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Menu,
  X,
  User,
  LogOut,
  ChevronDown,
  FolderKanban,
  ClipboardList,
  Settings,
  ShieldCheck,
  PawPrint,
  ArrowUpRight,
} from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";
import { ConfirmModal } from "@/components/ui/Modal";
import { useMounted } from "@/hooks/useMounted";

export interface NavbarProps {
  isLoggedIn?: boolean;
  userName?: string;
  variant?: "white" | "dark" | "titan";
  className?: string;
}

export default function Navbar({
  isLoggedIn: propIsLoggedIn,
  userName: propUserName,
  variant = "white",
  className,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [titanDrawerOpen, setTitanDrawerOpen] = React.useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = React.useState(false);
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  const { isLoggedIn: storeIsLoggedIn, user, logout } = useAuthStore();

  const mounted = useMounted();
  const isLoggedIn =
    propIsLoggedIn !== undefined ? propIsLoggedIn : mounted && storeIsLoggedIn;
  const userName =
    propUserName || (user?.full_name ? user.full_name.split(" ")[0] : "Prabowo");
  const fullName = user?.full_name || "Prabowo Subianto";

  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setUserDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserDropdownOpen(false);
        setTitanDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const handleLogout = async () => {
    setShowLogoutModal(false);
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
    setTitanDrawerOpen(false);
    await logout();
    router.push("/");
  };

  const navLinks = [
    { label: "AI Camera Scan", href: "/scan", match: ["/scan"] },
    { label: "Tanya Dokter", href: "/dokter", match: ["/dokter", "/konsultasi"] },
    { label: "Klinik Terdekat", href: "/klinik", match: ["/klinik"] },
    { label: "Komunitas", href: "/komunitas", match: ["/komunitas"] },
    { label: "Blog Edukasi", href: "/blog", match: ["/blog"] },
  ];

  /* ── TITAN MODE (Homepage full-bleed transparent top bar + '=' overlay drawer) ── */
  if (variant === "titan") {
    return (
      <>
        <header
          className={cn(
            "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
            scrolled
              ? "bg-[#133539]/90 backdrop-blur-md border-b border-white/10 py-3.5"
              : "bg-transparent py-6 sm:py-8",
            className
          )}
        >
          <nav className="max-w-7xl mx-auto px-6 sm:px-10 flex items-start justify-between">
            {/* Top-left Brand Wordmark */}
            <Link
              href="/"
              className="group inline-flex items-baseline text-[#f8fafc] select-none"
              aria-label="AniMedix Beranda"
            >
              <span
                className={cn(
                  "font-[family-name:var(--font-editorial)] uppercase tracking-[-0.02em] leading-[0.85] transition-all duration-300",
                  scrolled
                    ? "text-3xl sm:text-4xl"
                    : "text-5xl sm:text-7xl lg:text-[84px]"
                )}
              >
                AniMedix
              </span>
            </Link>

            {/* Top-right Minimalist 2-line Menu Trigger (=) */}
            <div className="flex items-center gap-4 pt-1">
              {scrolled && (
                <div className="hidden sm:flex items-center gap-2">
                  {isLoggedIn ? (
                    <Link
                      href="/dashboard"
                      className="rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-4 py-1.5 text-xs font-medium transition-colors"
                    >
                      Dashboard ({userName})
                    </Link>
                  ) : (
                    <>
                      <Link
                        href="/login"
                        className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white transition-colors"
                      >
                        Masuk
                      </Link>
                      <Link
                        href="/register"
                        className="rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-4 py-1.5 text-xs font-medium transition-colors"
                      >
                        Mulai Sekarang
                      </Link>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setTitanDrawerOpen(true)}
                aria-label="Buka menu navigasi"
                className="w-10 h-10 flex flex-col items-end justify-center gap-1.5 cursor-pointer group p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <span className="w-6 h-[1.5px] bg-[#f8fafc] transition-transform group-hover:w-7" />
                <span className="w-6 h-[1.5px] bg-[#f8fafc]" />
              </button>
            </div>
          </nav>
        </header>

        {/* Full-screen Editorial Overlay Menu */}
        {titanDrawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi AniMedix"
            className="fixed inset-0 z-50 bg-[#133539] text-[#f8fafc] flex flex-col justify-between p-6 sm:p-10"
          >
            <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
              <Link
                href="/"
                onClick={() => setTitanDrawerOpen(false)}
                className="font-[family-name:var(--font-editorial)] uppercase text-4xl sm:text-5xl tracking-[-0.02em] leading-none"
              >
                AniMedix
              </Link>
              <button
                type="button"
                onClick={() => setTitanDrawerOpen(false)}
                aria-label="Tutup menu"
                className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 my-auto py-8">
              <div className="lg:col-span-7 flex flex-col divide-y divide-white/10 border-t border-b border-white/10">
                {navLinks.map((link, idx) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setTitanDrawerOpen(false)}
                    className="py-4 sm:py-5 flex items-center justify-between group hover:pl-2 transition-all"
                  >
                    <div className="flex items-baseline gap-4">
                      <span className="font-mono text-xs text-[#21abb8]">
                        0{idx + 1}
                      </span>
                      <span className="font-display text-2xl sm:text-4xl font-normal tracking-tight group-hover:text-[#21abb8] transition-colors">
                        {link.label}
                      </span>
                    </div>
                    <ArrowUpRight className="w-5 h-5 text-white/40 group-hover:text-[#21abb8] transition-colors" />
                  </Link>
                ))}
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#21abb8]">
                    Portal Akun
                  </span>
                  {isLoggedIn ? (
                    <div className="space-y-3">
                      <p className="text-lg font-medium">{fullName}</p>
                      <div className="flex flex-wrap gap-2.5">
                        <Link
                          href="/dashboard"
                          onClick={() => setTitanDrawerOpen(false)}
                          className="rounded-full bg-[#f8fafc] text-[#133539] px-5 py-2.5 text-sm font-medium hover:bg-[#e2e8f0] transition-colors"
                        >
                          Dashboard Peternak
                        </Link>
                        <Link
                          href="/ternak"
                          onClick={() => setTitanDrawerOpen(false)}
                          className="rounded-full border border-white/20 px-5 py-2.5 text-sm font-medium hover:bg-white/10 transition-colors"
                        >
                          Daftar Ternak
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setTitanDrawerOpen(false);
                            setShowLogoutModal(true);
                          }}
                          className="rounded-full border border-red-400/30 text-red-300 px-5 py-2.5 text-sm font-medium hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          Keluar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      <Link
                        href="/register"
                        onClick={() => setTitanDrawerOpen(false)}
                        className="rounded-full bg-olive-base text-white hover:bg-olive-dark px-6 py-3 text-sm font-medium transition-colors"
                      >
                        Daftar Akun Peternak
                      </Link>
                      <Link
                        href="/login"
                        onClick={() => setTitanDrawerOpen(false)}
                        className="rounded-full border border-white/20 text-white hover:bg-white/10 px-6 py-3 text-sm font-medium transition-colors"
                      >
                        Masuk
                      </Link>
                    </div>
                  )}
                </div>

                <div className="text-xs text-[#cbd5e1]/70 space-y-1 border-t border-white/10 pt-5">
                  <p>AniMedix Veterinary Care • Indonesia</p>
                  <p>support@animedix.id</p>
                </div>
              </div>
            </div>

            <div className="max-w-7xl w-full mx-auto text-xs text-[#cbd5e1]/60 flex justify-between">
              <span>&copy; 2026 AniMedix Healthcare</span>
              <Link href="/bantuan" onClick={() => setTitanDrawerOpen(false)} className="hover:text-white">
                Pusat Bantuan
              </Link>
            </div>
          </div>
        )}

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
      </>
    );
  }

  /* ── STANDARD EDITORIAL NAVBAR (Subpages) ── */
  const isDark = variant === "dark";

  return (
    <>
      <header
        className={cn(
          "w-full sticky top-0 z-50 border-b backdrop-blur-md transition-colors",
          isDark
            ? "bg-[#133539]/90 border-white/10 text-[#f8fafc]"
            : "bg-[#f8fafc]/90 border-[#e2e8f0] text-[#133539]",
          className
        )}
      >
        <nav className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <span
              className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center",
                isDark ? "bg-white/10 text-[#f8fafc]" : "bg-[#133539] text-[#f8fafc]"
              )}
            >
              <PawPrint className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            </span>
            <span className="font-[family-name:var(--font-editorial)] uppercase text-2xl tracking-[-0.02em] leading-none">
              AniMedix
            </span>
          </Link>

          <div className="hidden lg:flex items-center gap-7">
            {navLinks.slice(1).map((link) => {
              const isActive = link.match.some((m) => pathname?.startsWith(m));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "text-sm font-body font-medium transition-colors",
                    isDark
                      ? isActive
                        ? "text-white"
                        : "text-[#64748b] hover:text-white"
                      : isActive
                      ? "text-[#133539] underline underline-offset-8 decoration-1"
                      : "text-[#475569] hover:text-[#133539]"
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-3">
            {isLoggedIn ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((prev) => !prev)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-full font-body font-medium text-sm border transition-colors cursor-pointer select-none",
                    isDark
                      ? "bg-white/10 border-white/15 text-white hover:bg-white/15"
                      : "bg-[#f0fdfa] border-[#cbd5e1] text-[#133539] hover:bg-[#e2e8f0]"
                  )}
                >
                  <div className="w-6 h-6 rounded-full bg-[#133539] text-[#f8fafc] flex items-center justify-center">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <span>{userName}</span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 opacity-60 transition-transform duration-150",
                      userDropdownOpen && "rotate-180"
                    )}
                  />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#e2e8f0] p-2 z-50 text-[#133539]">
                    <div className="p-3 bg-[#f0fdfa] rounded-xl mb-1.5 border border-[#e2e8f0]">
                      <p className="font-display font-medium text-sm truncate">
                        {fullName}
                      </p>
                      <p className="text-xs text-[#475569] font-body truncate">
                        {user?.email || "prabowosubianto@gmail.com"}
                      </p>
                    </div>

                    <div className="flex flex-col gap-0.5 text-sm font-body font-medium text-[#334155]">
                      <Link
                        href="/dashboard"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                      >
                        <FolderKanban className="w-4 h-4 text-teal-base" />
                        <span>Dashboard Peternak</span>
                      </Link>
                      <Link
                        href="/profil"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                      >
                        <User className="w-4 h-4 text-[#64748b]" />
                        <span>Profil Saya</span>
                      </Link>
                      <Link
                        href="/ternak"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                      >
                        <FolderKanban className="w-4 h-4 text-[#64748b]" />
                        <span>Daftar Hewan Ternak</span>
                      </Link>
                      <Link
                        href="/riwayat"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                      >
                        <ClipboardList className="w-4 h-4 text-[#64748b]" />
                        <span>Riwayat Pemeriksaan</span>
                      </Link>
                      <Link
                        href="/pengaturan"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#f0fdfa] hover:text-[#133539] transition-colors"
                      >
                        <Settings className="w-4 h-4 text-[#64748b]" />
                        <span>Pengaturan</span>
                      </Link>
                      {user?.role === "admin" && (
                        <Link
                          href="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-teal-tint/60 text-teal-base font-semibold transition-colors"
                        >
                          <ShieldCheck className="w-4 h-4 text-teal-base" />
                          <span>Portal Admin</span>
                        </Link>
                      )}
                    </div>

                    <div className="pt-1.5 mt-1.5 border-t border-[#e2e8f0]">
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setShowLogoutModal(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-semantic-error hover:bg-red-50 text-sm font-body font-medium transition-colors cursor-pointer text-left"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className={cn(
                    "font-body font-medium text-sm px-4 py-2 rounded-full transition-colors",
                    isDark
                      ? "text-[#cbd5e1] hover:text-white"
                      : "text-[#475569] hover:text-[#133539]"
                  )}
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className={cn(
                    "inline-flex items-center text-sm font-body font-medium px-5 py-2 rounded-full transition-colors",
                    isDark
                      ? "bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0]"
                      : "bg-olive-base text-white hover:bg-olive-dark"
                  )}
                >
                  Mulai Sekarang
                </Link>
              </div>
            )}
          </div>

          <div className="flex lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-black/5 transition-colors"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#f8fafc] text-[#133539] border-b border-[#e2e8f0] px-5 py-4 shadow-lg flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              {navLinks.slice(1).map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={link.match.some((m) => pathname?.startsWith(m)) ? "page" : undefined}
                  className={cn(
                    "px-3 py-2.5 rounded-xl text-sm font-body font-medium transition-colors",
                    link.match.some((m) => pathname?.startsWith(m))
                      ? "bg-[#f0fdfa] text-[#133539]"
                      : "text-[#475569] hover:bg-[#f0fdfa]"
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="pt-3 border-t border-[#e2e8f0] flex flex-col gap-2">
              {isLoggedIn ? (
                <div className="flex flex-col gap-2">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center py-2.5 rounded-full bg-[#133539] text-[#f8fafc] font-body font-medium text-sm"
                  >
                    Dashboard ({fullName})
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowLogoutModal(true);
                    }}
                    className="flex items-center justify-center gap-2 py-2.5 rounded-full border border-red-200 bg-red-50 text-semantic-error font-body font-medium text-sm cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center border border-[#cbd5e1] py-2.5 rounded-full font-body font-medium text-sm text-[#133539]"
                  >
                    Masuk
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center bg-olive-base text-white py-2.5 rounded-full font-body font-medium text-sm"
                  >
                    Mulai Sekarang
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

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
    </>
  );
}
