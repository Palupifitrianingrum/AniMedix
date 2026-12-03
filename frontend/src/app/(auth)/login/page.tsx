"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { getAccessToken } from "@/lib/api";
import { Input, Button, FormField } from "@/components/ui";
import {
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  Stethoscope,
  Camera,
} from "lucide-react";
import LogoMark from "@/components/layout/LogoMark";

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError, isLoggedIn, user } =
    useAuthStore();

  const [loginInput, setLoginInput] = React.useState("");
  const [password, setPassword] = React.useState("");

  React.useEffect(() => {
    if (isLoggedIn && user) {
      if (getAccessToken()) {
        router.push(getDashboardPathByRole(user.role));
      } else {
        useAuthStore.setState({
          user: null,
          token: null,
          refreshToken: null,
          isLoggedIn: false,
        });
      }
    }
  }, [isLoggedIn, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    const success = await login({ login: loginInput, password });
    if (success) {
      const currentUser = useAuthStore.getState().user;
      const targetPath = getDashboardPathByRole(currentUser?.role);
      router.push(targetPath);
      return;
    }
    const { requiresEmailVerification, pendingVerificationEmail } =
      useAuthStore.getState();
    if (requiresEmailVerification && pendingVerificationEmail) {
      router.push(
        `/verify-email?email=${encodeURIComponent(pendingVerificationEmail)}`,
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-teal-accent/20 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="font-[family-name:var(--font-editorial)] uppercase text-4xl sm:text-5xl tracking-[-0.02em] leading-none text-[#f8fafc]"
          >
            AniMedix
          </Link>
        </div>

        <div className="relative z-10 my-12 lg:my-0 space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-[#f8fafc] leading-[1.08] tracking-[-0.03em]">
            Portal Kesehatan Ternak Terintegrasi
          </h1>
          <p className="font-body text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Masuk untuk mengakses rekam medis kawanan ternak, hasil analisis
            kamera AI, serta konsultasi langsung bersama dokter hewan berizin.
          </p>

          <div className="pt-4 border-t border-white/10 space-y-3 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <Camera className="w-4 h-4 text-teal-accent shrink-0" />
              <span>Skrining gejala visual instan via AI Camera Scan</span>
            </div>
            <div className="flex items-center gap-3">
              <Stethoscope className="w-4 h-4 text-olive-light shrink-0" />
              <span>Terhubung ke 350+ dokter hewan terverifikasi SIP</span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-teal-accent shrink-0" />
              <span>
                Riwayat vaksinasi dan pengobatan tersimpan per ID ternak
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 font-mono">
          ANIMEDIX VETERINARY SYSTEMS • ID
        </div>
      </div>

      {/* Right: Clean Focused Login Workspace */}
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

        <div className="w-full max-w-md mx-auto my-10">
          <div className="mb-8">
            <h2 className="font-display text-3xl font-bold text-teal-dark tracking-tight">
              Masuk ke Akun
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Masukkan kredensial peternak, dokter hewan, atau admin Anda.
            </p>
          </div>

          {error && (
            <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-body font-medium flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField label="Username atau Email">
              <Input
                type="text"
                placeholder="Masukkan username atau email"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                required
                className="h-12"
              />
            </FormField>

            <div>
              <FormField label="Kata Sandi">
                <Input
                  type="password"
                  placeholder="Masukkan kata sandi Anda"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-12"
                />
              </FormField>
              <div className="mt-2 flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-teal-base hover:text-teal-dark underline underline-offset-4"
                >
                  Lupa kata sandi?
                </Link>
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-5">
              <Button
                type="submit"
                variant="primary"
                shape="rounded"
                size="lg"
                isLoading={isLoading}
                className="w-full"
              >
                Masuk
              </Button>

              <div className="w-full text-center pt-5 border-t border-slate-200/80">
                <span className="text-sm font-body text-slate-500">
                  Belum punya akun?{" "}
                </span>
                <Link
                  href="/register"
                  className="text-sm font-body font-semibold text-teal-base hover:text-teal-dark underline underline-offset-4"
                >
                  Daftar Sekarang
                </Link>
              </div>
            </div>
          </form>
        </div>

        <div className="text-xs text-slate-400 text-center lg:text-left">
          &copy; 2026 AniMedix Healthcare
        </div>
      </div>
    </div>
  );
}
