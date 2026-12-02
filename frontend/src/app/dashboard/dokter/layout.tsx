import type { Metadata } from "next";
import { DoctorShell } from "@/components/dokter/DoctorShell";
import { DoctorToastHost } from "@/components/dokter/DoctorToast";
import { RoleGuard } from "@/components/auth/RoleGuard";

export const metadata: Metadata = {
  title: "Portal Dokter Hewan — AniMedix",
  description: "Dashboard klinis dokter hewan AniMedix: triase AI, konsultasi, rekam medis SOAP, dan resep digital.",
};

export default function DoctorPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRoles={["dokter"]}>
      <DoctorShell>{children}</DoctorShell>
      <DoctorToastHost />
    </RoleGuard>
  );
}
