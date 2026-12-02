import type { Metadata } from "next";
import { DoctorShell } from "@/components/dokter/DoctorShell";
import { DoctorToastHost } from "@/components/dokter/DoctorToast";

export const metadata: Metadata = {
  title: "Portal Dokter Hewan — AniMedix",
  description: "Dashboard klinis dokter hewan AniMedix: triase AI, konsultasi, rekam medis SOAP, dan resep digital.",
};

export default function DoctorPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DoctorShell>{children}</DoctorShell>
      <DoctorToastHost />
    </>
  );
}
