import { redirect } from "next/navigation";

export default function DoctorVerificationRedirectPage() {
  redirect("/profil?daftar_dokter=1#verifikasi-dokter");
}
