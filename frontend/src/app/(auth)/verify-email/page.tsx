"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { getDashboardPathByRole } from "@/lib/auth-redirect";
import { Input, Button, FormField } from "@/components/ui";
import { ArrowLeft, AlertCircle, CheckCircle2, MailCheck, RefreshCw } from "lucide-react";

export default function VerifyEmailPage() {
  return (
    <React.Suspense fallback={null}>
      <VerifyEmailContent />
    </React.Suspense>
  );
}

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const {
    verifyEmail,
    resendOtp,
    pendingVerificationEmail,
    isLoading,
    error,
    clearError,
    isLoggedIn,
    user,
  } = useAuthStore();

  const [email, setEmail] = React.useState(emailParam || pendingVerificationEmail || "");
  const [code, setCode] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!email && (emailParam || pendingVerificationEmail)) {
      setEmail(emailParam || pendingVerificationEmail || "");
    }
  }, [email, emailParam, pendingVerificationEmail]);

  React.useEffect(() => {
    if (isLoggedIn && user) {
      router.push(getDashboardPathByRole(user.role));
    }
  }, [isLoggedIn, user, router]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setInfoMessage(null);
    const success = await verifyEmail(email, code);
    if (success) {
      const currentUser = useAuthStore.getState().user;
      router.push(getDashboardPathByRole(currentUser?.role));
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !email.trim()) return;
    clearError();
    const msg = await resendOtp(email);
    if (msg) {
      setInfoMessage(msg);
      setCooldown(60);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[#f8fafc]">
      {/* Left Brand Monolith */}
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
            className="font-[family-name:var(--font-editorial)] uppercase text-4xl sm:text-5xl tracking-[-0.02em] leading-none text-[#f8fafc]"
          >
            AniMedix
          </Link>
        </div>

        <div className="relative z-10 my-12 lg:my-0 space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#21abb8]">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-normal text-[#f8fafc] leading-[1.1] tracking-[-0.03em]">
            Verifikasi Email Akun Anda
          </h1>
          <p className="font-body text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Kami mengirimkan kode OTP 6 digit ke alamat email Anda. Masukkan kode
            tersebut untuk mengaktifkan akun dan masuk ke portal.
          </p>
        </div>

        <div className="relative z-10 text-xs text-slate-400 font-mono">
          ANIMEDIX • EMAIL VERIFICATION
        </div>
      </div>

      {/* Right Form Workspace */}
      <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-12 lg:p-16 bg-surface-bg lg:bg-white">
        <div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-sm font-body font-semibold text-slate-600 hover:text-teal-dark transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Masuk</span>
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto my-10">
          <div className="mb-6">
            <h2 className="font-display text-3xl font-bold text-teal-dark tracking-tight">
              Masukkan Kode OTP
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Kode verifikasi berlaku selama 10 menit.
            </p>
          </div>

          <div className="mb-5 rounded-xl bg-teal-tint/60 border border-teal-accent/30 px-4 py-3 text-xs text-teal-dark font-body">
            Mode Mock: Gunakan kode OTP <span className="font-mono font-bold">123456</span> untuk verifikasi.
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-body font-medium flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-body font-medium flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField label="Email Terdaftar" required>
              <Input
                type="email"
                placeholder="email@contoh.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-12"
              />
            </FormField>

            <FormField label="Kode OTP (6 Digit)" required>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                required
                className="h-12 font-mono tracking-[0.35em] text-center text-lg"
              />
            </FormField>

            <Button
              type="submit"
              variant="primary"
              shape="rounded"
              size="lg"
              isLoading={isLoading}
              className="w-full"
            >
              Verifikasi &amp; Masuk
            </Button>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200/80 text-sm">
              <span className="text-slate-500 font-body">Tidak menerima kode?</span>
              <button
                type="button"
                disabled={cooldown > 0 || !email.trim()}
                onClick={handleResend}
                className="inline-flex items-center gap-1.5 font-semibold text-teal-base hover:text-teal-dark disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{cooldown > 0 ? `Kirim ulang (${cooldown}d)` : "Kirim Ulang OTP"}</span>
              </button>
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

