import * as React from "react";
import type { Metadata } from "next";
import AdminShell from "@/components/admin/AdminShell";
import { RoleGuard } from "@/components/auth/RoleGuard";

export const metadata: Metadata = {
  title: "AniMedix - Portal Admin",
};

/* Shell Admin: sidebar gelap + topbar pencarian global. Rute: /admin/... */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRoles={["admin"]}>
      <AdminShell>{children}</AdminShell>
    </RoleGuard>
  );
}
