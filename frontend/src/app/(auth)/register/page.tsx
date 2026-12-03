"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { Input, Button, FormField } from "@/components/ui";
import { ArrowLeft, AlertCircle, CheckCircle2 } from "lucide-react";
import LogoMark from "@/components/layout/LogoMark";

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading, error, clearError, isLoggedIn, user } =
    useAuthStore();

  const [step, setStep] = React.useState<1 | 2>(1);

  const [formData, setFormData] = React.useState({
    fullName: "",
    address: "",
    phone: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [validationError, setValidationError] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    if (isLoggedIn && user) {
      router.push(getDashboardPathByRole(user.role));
    }
  }, [isLoggedIn, user, router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    clearError();

    if (!formData.fullName.trim()) {
      setValidationError("Nama lengkap wajib diisi.");
      return;
    }
    if (!formData.phone.trim()) {
      setValidationError("Nomor handphone wajib diisi.");
      return;
    }

    setStep(2);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    clearError();

    if (
      !formData.username.trim() ||
      !formData.email.trim() ||
      !formData.password.trim()
    ) {
      setValidationError("Username, email, dan kata sandi wajib diisi.");
      return;
    }

    if (formData.password.length < 8) {
      setValidationError("Kata sandi minimal 8 karakter.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setValidationError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    const success = await register({
      full_name: formData.fullName,
      address: formData.address,
      phone: formData.phone,
      username: formData.username,
      email: formData.email,
      password: formData.password,
    });

    if (success) {
      router.push(
        `/verify-email?email=${encodeURIComponent(formData.email.trim())}`,
      );
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#f8fafc]">
      {/* Left: Full-Height Obsidian Editorial Brand Monolith */}
      <div className="lg:col-span-5 bg-[#133539] text-[#f8fafc] p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3 font-[family-name:var(--font-editorial)] uppercase text-4xl sm:text-5xl tracking-[-0.02em] leading-none text-[#f8fafc]"
          >
            AniMedix
          </Link>
        </div>

        <div className="relative z-10 my-12 lg:my-0 space-y-6">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-[#f8fafc] leading-[1.08] tracking-[-0.03em]">
              Buat Akun Peternak
            </h1>
            <p className="font-body text-sm sm:text-base text-slate-300 mt-3 leading-relaxed max-w-md">
              Lengkapi data diri dan kredensial akun untuk mulai mencatat
              riwayat medis ternak serta berkonsultasi dengan dokter hewan.
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/10 text-sm font-body">
            <div className="flex items-center gap-3">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  step >= 1 ? "text-teal-accent" : "text-slate-500"
                }`}
              />
              <span
                className={
                  step === 1 ? "text-white font-semibold" : "text-slate-300"
                }
              >
                01. Data Diri &amp; Lokasi Kandang
              </span>
            </div>
            <div className="flex items-center gap-3">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  step === 2 ? "text-teal-accent" : "text-slate-500"
                }`}
              />
              <span
                className={
                  step === 2 ? "text-white font-semibold" : "text-slate-400"
                }
              >
                02. Kredensial &amp; Keamanan Akun
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 font-mono">
          LANGKAH {step} DARI 2
        </div>
      </div>

      {/* Right: Registration Form Workspace */}
      <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-12 lg:p-16 bg-surface-bg lg:bg-white">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-body font-semibold text-slate-600 hover:text-teal-dark transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto my-8">
          <div className="mb-6 flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold text-teal-dark tracking-tight">
                Pendaftaran
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {step === 1
                  ? "Informasi identitas dan kontak aktif"
                  : "Pengaturan akses akun Anda"}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-teal-base bg-teal-tint px-2.5 py-1 rounded-md border border-teal-accent/25 tabular-nums">
              {step}/2
            </span>
          </div>

          {(error || validationError) && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-body font-medium flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError || error}</span>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleNextStep} className="space-y-4">
              <FormField label="Nama Lengkap" required>
                <Input
                  name="fullName"
                  placeholder="Contoh: Prabowo Subianto"
                  value={formData.fullName}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <FormField label="Alamat Kandang / Domisili">
                <Input
                  name="address"
                  placeholder="Alamat lengkap peternakan"
                  value={formData.address}
                  onChange={handleChange}
                />
              </FormField>

              <FormField label="Nomor Handphone / WhatsApp" required>
                <Input
                  name="phone"
                  type="tel"
                  placeholder="0812xxxxxxxx"
                  value={formData.phone}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <div className="pt-3 flex flex-col gap-4">
                <Button
                  type="submit"
                  variant="primary"
                  shape="rounded"
                  size="lg"
                  className="w-full"
                >
                  Lanjutkan
                </Button>

                <div className="w-full text-center pt-4 border-t border-slate-200/80">
                  <span className="text-sm font-body text-slate-500">
                    Sudah punya akun?{" "}
                  </span>
                  <Link
                    href="/login"
                    className="text-sm font-body font-semibold text-teal-base hover:text-teal-dark underline underline-offset-4"
                  >
                    Masuk di sini
                  </Link>
                </div>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleFinalSubmit} className="space-y-4">
              <FormField label="Username" required>
                <Input
                  name="username"
                  placeholder="Pilih username unik"
                  value={formData.username}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <FormField label="Email" required>
                <Input
                  name="email"
                  type="email"
                  placeholder="email@contoh.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <FormField label="Kata Sandi" required>
                <Input
                  name="password"
                  type="password"
                  placeholder="Minimal 8 karakter"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <FormField label="Konfirmasi Kata Sandi" required>
                <Input
                  name="confirmPassword"
                  type="password"
                  placeholder="Ulangi kata sandi"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  required
                />
              </FormField>

              <div className="pt-3 grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  shape="rounded"
                  size="lg"
                  onClick={() => {
                    setValidationError(null);
                    setStep(1);
                  }}
                >
                  Kembali
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  shape="rounded"
                  size="lg"
                  isLoading={isLoading}
                >
                  Daftar Akun
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="text-xs text-slate-400 text-center lg:text-left">
          &copy; 2026 AniMedix Healthcare
        </div>
      </div>
    </div>
  );
}
