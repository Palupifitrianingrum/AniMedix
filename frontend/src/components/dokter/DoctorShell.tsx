"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  LayoutDashboard,
  Menu,
  MessageSquareHeart,
  Search,
  Settings,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import LogoMark from "@/components/layout/LogoMark";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { toast } from "@/components/dokter/DoctorToast";
import { VerificationGateBanner } from "@/components/dokter/VerificationGateBanner";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "consultations" | "notifications" | "verification";
}

const NAV: NavItem[] = [
  { href: "/dashboard/dokter", label: "Dashboard", icon: LayoutDashboard },
  {
    href: "/dashboard/dokter/konsultasi",
    label: "Konsultasi",
    icon: MessageSquareHeart,
    badgeKey: "consultations",
  },
  { href: "/dashboard/dokter/pendapatan", label: "Pendapatan", icon: Wallet },
  {
    href: "/dashboard/dokter/notifikasi",
    label: "Notifikasi",
    icon: Bell,
    badgeKey: "notifications",
  },
  {
    href: "/dashboard/dokter/pengaturan",
    label: "Profil & Pengaturan",
    icon: Settings,
  },
];

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout: authLogout } = useAuthStore();
  const { consultations, notifications, verification } = useDoctorPortalStore();

  const pendingConsultations = consultations.filter(
    (c) => c.status === "menunggu" && c.payment?.status === "paid",
  ).length;
  const unreadNotifications = notifications.filter((n) => !n.is_read).length;
  const needsVerification = verification.verification_status !== "verified";

  const logout = async () => {
    await authLogout();
    toast("Anda telah keluar dari portal dokter");
    router.push("/login");
  };

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-teal-dark px-4 py-6 text-[#d7ecea] transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <Link
          href="/dashboard/dokter"
          className="mb-6 flex items-center justify-between px-2"
          onClick={onClose}
        >
          <span className="flex items-center gap-3">
            <LogoMark className="h-9 w-9" />
            <strong className="block font-[family-name:var(--font-editorial)] text-2xl uppercase leading-none tracking-[-0.02em] text-[#f8fafc]">
              AniMedix
            </strong>
          </span>
          <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#9dd8d3]">
            DOKTER
          </span>
        </Link>

        <nav
          aria-label="Menu dokter"
          className="flex flex-col gap-1 overflow-y-auto pr-1"
        >
          {NAV.map(({ href, label, icon: Icon, badgeKey }) => {
            const active =
              href === "/dashboard/dokter"
                ? pathname === "/dashboard/dokter"
                : pathname?.startsWith(href);

            let badgeCount = 0;
            if (badgeKey === "consultations") badgeCount = pendingConsultations;
            if (badgeKey === "notifications") badgeCount = unreadNotifications;

            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-bold transition-colors",
                  active
                    ? "bg-olive-light text-[#18321a]"
                    : "text-[#b8d6d3] hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon
                  className="h-4.5 w-4.5 shrink-0 stroke-[1.8]"
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
                {badgeCount > 0 && (
                  <span className="ml-auto rounded-full bg-coral-accent px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                    {badgeCount}
                  </span>
                )}
                {badgeKey === "verification" && needsVerification && (
                  <span className="ml-auto h-2 w-2 rounded-full bg-[#f59e0b]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3.5 py-3">
            <span
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-full ring-4",
                verification.verification_status === "verified"
                  ? "bg-[#77e0e4] ring-[#77e0e4]/20"
                  : "bg-amber-400 ring-amber-400/20",
              )}
            />
            <div className="min-w-0 flex-1">
              <b className="block text-[12.5px] text-white">
                {verification.verification_status === "verified"
                  ? "Akun Terverifikasi"
                  : "Status Verifikasi"}
              </b>
              <small className="block truncate text-[11.5px] text-[#8fb7b4]">
                {verification.verification_status === "verified"
                  ? "Aktif menerima konsultasi"
                  : verification.verification_status === "revision"
                    ? "Perlu revisi dokumen"
                    : verification.verification_status === "rejected"
                      ? "Ditolak admin"
                      : verification.submitted_at
                        ? "Sedang ditinjau admin"
                        : "Belum unggah berkas"}
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="rounded-xl bg-white/10 py-2.5 text-sm font-bold text-white transition hover:bg-white/15 cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </aside>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
    </>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const {
    doctorProfile,
    verification,
    notifications,
    globalQuery,
    setGlobalQuery,
    markAllNotificationsRead,
  } = useDoctorPortalStore();
  const [notifOpen, setNotifOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const initials = (doctorProfile.full_name || "DR")
    .split(/\s+/)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center gap-4 border-b border-border-hairline bg-white/90 px-4 backdrop-blur-md sm:px-8">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Buka menu"
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-hairline lg:hidden cursor-pointer"
      >
        <Menu className="h-5 w-5" />
      </button>

      <label className="flex h-11 max-w-xl flex-1 items-center gap-2.5 rounded-xl border border-border-hairline bg-[#f1f6f8] px-3.5 text-slate-500 focus-within:border-teal-accent focus-within:bg-white">
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={globalQuery}
          onChange={(e) => setGlobalQuery(e.target.value)}
          placeholder="Cari nama peternak, hewan, atau ID konsultasi..."
          className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-slate-400"
        />
      </label>

      <div className="ml-auto flex items-center gap-3">
        <div ref={wrapRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Notifikasi"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-hairline bg-white hover:bg-[#f1f6f8] cursor-pointer"
          >
            <Bell className="h-4.5 w-4.5 text-foreground" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-coral-accent" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2.5 w-[340px] rounded-2xl border border-border-hairline bg-white p-4 shadow-[0_18px_40px_rgba(19,53,57,0.14)]">
              <div className="mb-3 flex items-center justify-between">
                <strong className="font-display text-sm font-bold text-foreground">
                  Notifikasi ({unreadCount} belum dibaca)
                </strong>
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="text-xs font-bold text-teal-primary hover:underline cursor-pointer"
                >
                  Tandai semua
                </button>
              </div>
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Belum ada notifikasi.
                  </p>
                ) : (
                  notifications.slice(0, 5).map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        "rounded-xl border border-border-hairline p-3",
                        !n.is_read ? "bg-[#eef7f8]" : "bg-[#f8fafc]",
                      )}
                    >
                      <p className="text-xs font-bold text-foreground">
                        {n.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {n.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
              <Link
                href="/dashboard/dokter/notifikasi"
                onClick={() => setNotifOpen(false)}
                className="mt-3 block text-center text-xs font-bold text-teal-primary hover:underline"
              >
                Lihat semua notifikasi →
              </Link>
            </div>
          )}
        </div>

        <Link
          href="/dashboard/dokter/pengaturan"
          className="flex items-center gap-2.5 rounded-full border border-border-hairline bg-white py-1 pl-1.5 pr-3.5 transition hover:border-teal-accent"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-dark text-xs font-bold text-white">
            {initials}
          </span>
          <span className="hidden text-left sm:block">
            <span className="block text-xs font-bold leading-tight text-foreground">
              {doctorProfile.full_name}
            </span>
            <span className="block text-[11px] text-slate-500">
              {verification.verification_status === "verified"
                ? "Dokter Terverifikasi"
                : "Belum Terverifikasi"}
            </span>
          </span>
        </Link>
      </div>
    </header>
  );
}

export function DoctorShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { user, isLoggedIn } = useAuthStore();
  const { hydrateAll } = useDoctorPortalStore();

  // Route guard for role === "dokter" & initial backend hydration + 5s polling
  React.useEffect(() => {
    if (isLoggedIn && user && user.role !== "dokter") {
      router.replace(getDashboardPathByRole(user.role));
      return;
    }
    if (isLoggedIn && user?.role === "dokter") {
      void hydrateAll();
      const timer = setInterval(() => {
        if (!document.hidden) void hydrateAll();
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [isLoggedIn, user, router, hydrateAll]);

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setOpen(true)} />
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-7 sm:px-8">
          <VerificationGateBanner />
          {children}
        </main>
        <footer className="mt-auto border-t border-white/10 bg-teal-dark text-[#b8d6d3]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs sm:px-8">
            <p className="font-semibold text-white">
              AniMedix Portal Dokter Hewan
            </p>
            <p className="text-[#8fb7b4]">
              © {new Date().getFullYear()} AniMedix. Layanan Telemedisin &
              Verifikasi Veteriner.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
