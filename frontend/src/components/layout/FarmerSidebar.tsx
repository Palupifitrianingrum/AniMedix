"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { ConfirmModal } from "@/components/ui/Modal";
import {
  User,
  FolderKanban,
  ClipboardList,
  Archive,
  Settings,
  HelpCircle,
  LogOut,
  ShieldCheck,
} from "lucide-react";

import { useAuthStore } from "@/store/useAuthStore";

export interface FarmerSidebarProps {
  userName?: string;
  userRole?: string;
  avatarUrl?: string;
  className?: string;
}

export default function FarmerSidebar({
  userName: propUserName,
  userRole: propUserRole,
  className,
}: FarmerSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const { user, logout } = useAuthStore();

  const userName = propUserName || user?.full_name || "Prabowo";
  const userRole =
    propUserRole ||
    (user?.role === "peternak" ? "Peternak Terverifikasi" : "Pengguna");

  const menuItems = [
    {
      label: "Profil Publik",
      href: "/profil",
      icon: <User className="w-4 h-4" />,
    },
    {
      label: "Daftar Ternak",
      href: "/ternak",
      icon: <FolderKanban className="w-4 h-4" />,
    },
    {
      label: "Riwayat Pemeriksaan",
      href: "/riwayat",
      icon: <ClipboardList className="w-4 h-4" />,
    },
    {
      label: "Arsip",
      href: "/arsip",
      icon: <Archive className="w-4 h-4" />,
    },
    {
      label: "Pengaturan",
      href: "/pengaturan",
      icon: <Settings className="w-4 h-4" />,
    },
    {
      label: "Pusat Bantuan",
      href: "/bantuan",
      icon: <HelpCircle className="w-4 h-4" />,
    },
  ];

  const handleLogout = async () => {
    setShowLogoutModal(false);
    await logout();
    router.push("/login");
  };

  return (
    <>
      <aside
        className={cn(
          "w-full lg:w-68 bg-surface-card border border-slate-200/85 rounded-2xl p-4 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col shrink-0 gap-4",
          className
        )}
      >
        {/* Profile Card Header */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-teal-tint/60 border border-teal-accent/20">
          <div className="w-11 h-11 rounded-xl bg-teal-dark text-white flex items-center justify-center shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="flex flex-col overflow-hidden">
            <h3 className="font-display font-bold text-base text-teal-dark truncate leading-tight">
              {userName}
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-body font-medium text-teal-base truncate mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-olive-base" />
              {userRole}
            </span>
          </div>
        </div>

        {/* Navigation Menu Items */}
        <nav className="flex flex-col gap-1 flex-1" aria-label="Menu Peternak">
          {menuItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/profil" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-body text-sm font-semibold transition-colors select-none",
                  isActive
                    ? "bg-olive-wash text-olive-dark border border-olive-base/25"
                    : "text-slate-600 hover:bg-slate-50 hover:text-teal-dark border border-transparent"
                )}
              >
                <span
                  className={cn(
                    "shrink-0 transition-colors",
                    isActive ? "text-olive-base" : "text-slate-400"
                  )}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout Button */}
        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-semantic-error hover:bg-red-50 font-body text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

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
