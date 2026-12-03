"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import LogoMark from "@/components/layout/LogoMark";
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
    propUserName ||
    (user?.full_name ? user.full_name.split(" ")[0] : "Prabowo");
  const fullName = user?.full_name || "Prabowo Subianto";

  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onScroll = () => {
      const threshold = Math.max(window.innerHeight - 100, 320);
      setScrolled(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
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
    {
      label: "Tanya Dokter",
      href: "/dokter",
      match: ["/dokter", "/konsultasi"],
    },
    { label: "Klinik Terdekat", href: "/klinik", match: ["/klinik"] },
    { label: "Komunitas", href: "/komunitas", match: ["/komunitas"] },
    { label: "Blog Edukasi", href: "/blog", match: ["/blog"] },
  ];

  /* ── TITAN MODE (Homepage full-bleed transparent top bar + '=' overlay drawer) ── */
  if (variant === "titan") {
    const menuTrigger = (
      <button
        type="button"
        onClick={() => setTitanDrawerOpen(true)}
        aria-label="Buka menu navigasi"
        className="w-10 h-10 flex flex-col items-end justify-center gap-1.5 cursor-pointer group p-1.5 rounded-lg hover:bg-white/10 transition-colors"
      >
        <span className="w-6 h-[1.5px] bg-[#f8fafc] transition-transform group-hover:w-7" />
        <span className="w-6 h-[1.5px] bg-[#f8fafc]" />
      </button>
    );

    return (
      <>
        {/* 1. Hero top bar: anchored at top of hero (scrolls with the hero photo) */}
        <header
          className={cn(
            "absolute top-0 left-0 right-0 z-30 bg-transparent py-6 sm:py-8",
            className,
          )}
        >
          <nav className="w-full px-6 sm:px-10 lg:px-14 flex items-start justify-between">
            <Link
              href="/"
              className="group inline-flex items-center gap-3 sm:gap-5 text-[#f8fafc] select-none"
              aria-label="AniMedix Beranda"
            >
              <span className="font-[family-name:var(--font-editorial)] uppercase tracking-[-0.02em] leading-[0.82] text-5xl sm:text-7xl lg:text-[96px] xl:text-[112px]">
                AniMedix
              </span>
            </Link>
            <div className="flex items-center gap-4 pt-1">{menuTrigger}</div>
          </nav>
        </header>

        {/* 2. Compact fixed bar: appears only after scrolling past the hero photo */}
        <header
          aria-hidden={!scrolled}
          className={cn(
            "fixed top-0 left-0 right-0 z-50 bg-[#133539]/95 backdrop-blur-md border-b border-white/10 py-3.5 transition-all duration-300",
            scrolled
              ? "opacity-100 translate-y-0"
              : "opacity-0 -translate-y-full pointer-events-none",
            className,
          )}
        >
          <nav className="w-full px-6 sm:px-10 lg:px-14 flex items-start justify-between">
            <Link
              href="/"
              className="group inline-flex items-center gap-3 sm:gap-5 text-[#f8fafc] select-none"
              aria-label="AniMedix Beranda"
            >
              <span className="font-[family-name:var(--font-editorial)] uppercase tracking-[-0.02em] leading-[0.82] text-3xl sm:text-4xl">
                AniMedix
              </span>
            </Link>

            <div className="flex items-center gap-4 pt-1">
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
              {menuTrigger}
            </div>
          </nav>
        </header>

        {/* Full-screen TITAN-Style Frosted Overlay Menu */}
        {titanDrawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi AniMedix"
            className="fixed inset-0 z-50 bg-[#133539]/78 backdrop-blur-2xl text-[#f8fafc] flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-6 sm:pt-8 pb-10 sm:pb-14"
          >
            {/* Top Row: Corner Wordmark + Auth Pills & Close X */}
            <div className="w-full flex items-start justify-between gap-4">
              <Link
                href="/"
                onClick={() => setTitanDrawerOpen(false)}
                className="font-[family-name:var(--font-editorial)] uppercase text-5xl sm:text-7xl lg:text-[96px] xl:text-[112px] tracking-[-0.02em] leading-[0.82] select-none"
              >
                AniMedix
              </Link>
              <div className="flex items-center gap-2.5 pt-1">
                {isLoggedIn ? (
                  <>
                    <Link
                      href="/dashboard"
                      onClick={() => setTitanDrawerOpen(false)}
                      className="rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-4 py-1.5 text-xs font-medium transition-colors"
                    >
                      Dashboard ({userName})
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setTitanDrawerOpen(false);
                        setShowLogoutModal(true);
                      }}
                      className="rounded-full bg-white/15 border border-white/15 text-[#f8fafc] hover:bg-white/25 px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                    >
                      Keluar
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setTitanDrawerOpen(false)}
                      className="rounded-full bg-white/15 border border-white/15 text-[#f8fafc] hover:bg-white/25 px-4 py-1.5 text-xs font-medium transition-colors"
                    >
                      Masuk
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setTitanDrawerOpen(false)}
                      className="rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-4 py-1.5 text-xs font-medium transition-colors"
                    >
                      Mulai Sekarang
                    </Link>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setTitanDrawerOpen(false)}
                  aria-label="Tutup menu"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#f8fafc]/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer ml-1"
                >
                  <X className="w-5 h-5 stroke-[1.75]" />
                </button>
              </div>
            </div>

            {/* Bottom Row: Minimal Vertical Links (Left) + Featured Card (Right) */}
            <div className="w-full flex flex-col md:flex-row md:items-end justify-between gap-10">
              <nav aria-label="Navigasi utama" className="flex flex-col gap-3">
                {[{ label: "Beranda", href: "/" }, ...navLinks].map((link) => {
                  const isActive =
                    link.href === "/"
                      ? pathname === "/"
                      : pathname?.startsWith(link.href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setTitanDrawerOpen(false)}
                      className={cn(
                        "inline-flex items-center gap-2 font-display text-lg sm:text-xl font-normal tracking-[-0.01em] transition-colors",
                        isActive
                          ? "text-[#f8fafc]"
                          : "text-[#cbd5e1]/55 hover:text-[#f8fafc]",
                      )}
                    >
                      <span>{link.label}</span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="w-1 h-1 rounded-full bg-[#f8fafc]"
                        />
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Bottom-Right Featured Card */}
              <div className="relative w-full max-w-sm rounded-2xl bg-[#f8fafc] text-[#133539] p-6 sm:p-7 shadow-2xl overflow-hidden">
                <div className="relative z-10 max-w-[230px]">
                  <span className="font-display text-xl sm:text-2xl font-normal text-[#64748b] block leading-tight">
                    AniMedix
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-normal text-[#133539] tracking-[-0.02em] leading-tight">
                    AI Camera Scan
                  </h3>
                  <p className="font-body text-xs text-[#475569] mt-3 leading-relaxed">
                    Deteksi gejala penyakit ternak secara instan langsung dari
                    kamera ponsel Anda.
                  </p>
                  <div className="mt-5">
                    <Link
                      href="/scan"
                      onClick={() => setTitanDrawerOpen(false)}
                      className="inline-flex items-center justify-center rounded-full bg-[#133539] text-[#f8fafc] hover:bg-[#1f646b] px-5 py-2 text-xs font-medium transition-colors"
                    >
                      Coba Sekarang
                    </Link>
                  </div>
                </div>

                {/* Subtle Concentric Line-Art Accent */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 140"
                  className="pointer-events-none absolute -bottom-6 -right-6 w-44 h-36 text-[#cbd5e1]"
                  fill="none"
                >
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <ellipse
                      key={i}
                      cx="110"
                      cy="75"
                      rx="64"
                      ry="22"
                      transform={`translate(0, ${i * 9})`}
                      stroke="currentColor"
                      strokeWidth="1"
                    />
                  ))}
                </svg>
              </div>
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
          className,
        )}
      >
        <nav className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <LogoMark className="w-8 h-8 rounded-lg" />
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
                        : "text-[#475569] hover:text-[#133539]",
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
                      : "bg-[#f0fdfa] border-[#cbd5e1] text-[#133539] hover:bg-[#e2e8f0]",
                  )}
                >
                  <div className="w-6 h-6 rounded-full bg-[#133539] text-[#f8fafc] flex items-center justify-center overflow-hidden">
                    {user?.avatar ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={user.avatar}
                        alt={userName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <span>{userName}</span>
                  <ChevronDown
                    className={cn(
                      "w-3.5 h-3.5 opacity-60 transition-transform duration-150",
                      userDropdownOpen && "rotate-180",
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
                      : "text-[#475569] hover:text-[#133539]",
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
                      : "bg-olive-base text-white hover:bg-olive-dark",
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
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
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
                  aria-current={
                    link.match.some((m) => pathname?.startsWith(m))
                      ? "page"
                      : undefined
                  }
                  className={cn(
                    "px-3 py-2.5 rounded-xl text-sm font-body font-medium transition-colors",
                    link.match.some((m) => pathname?.startsWith(m))
                      ? "bg-[#f0fdfa] text-[#133539]"
                      : "text-[#475569] hover:bg-[#f0fdfa]",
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
