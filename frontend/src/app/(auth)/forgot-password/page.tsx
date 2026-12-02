"use client";

import * as React from "react";
import Link from "next/link";
import { authService } from "@/services/auth";
import { Input, Button, FormField } from "@/components/ui";
import { ArrowLeft, AlertCircle, CheckCircle2, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  const [step, setStep] = React.useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setIsLoading(true);
    try {
      const res = await authService.forgotPassword({ email });
      setInfoMessage(res.message);
      setStep("reset");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal mengirim kode reset.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.resetPassword({
        email,
        code,
        new_password: newPassword,
      });
      setInfoMessage(res.message);
      setStep("done");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal mereset kata sandi.");
    } finally {
      setIsLoading(false);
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
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-normal text-[#f8fafc] leading-[1.1] tracking-[-0.03em]">
            Atur Ulang Kata Sandi
          </h1>
          <p className="font-body text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Masukkan email akun Anda untuk menerima kode OTP 6 digit dan membuat
            kata sandi baru yang aman.
          </p>
        </div>

        <div className="relative z-10 text-xs text-slate-400 font-mono">
          ANIMEDIX • PASSWORD RECOVERY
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
          {step === "request" && (
            <>
              <div className="mb-6">
                <h2 className="font-display text-3xl font-bold text-teal-dark tracking-tight">
                  Lupa Kata Sandi
                </h2>
                <p className="text-sm text-slate-500 mt-1.5">
                  Kami akan mengirimkan kode OTP reset ke email terdaftar Anda.
                </p>
              </div>

              {error && (
                <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-body font-medium flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRequestOtp} className="space-y-5">
                <FormField label="Email Akun" required>
                  <Input
                    type="email"
                    placeholder="email@contoh.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-12"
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
                  Kirim Kode Reset
                </Button>
              </form>
            </>
          )}

          {step === "reset" && (
            <>
              <div className="mb-6">
                <h2 className="font-display text-3xl font-bold text-teal-dark tracking-tight">
                  Buat Kata Sandi Baru
                </h2>
                <p className="text-sm text-slate-500 mt-1.5">
                  Masukkan kode OTP dan kata sandi baru minimal 8 karakter.
                </p>
              </div>

              {infoMessage && (
                <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-body font-medium flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <div className="mb-5 rounded-xl bg-teal-tint/60 border border-teal-accent/30 px-4 py-3 text-xs text-teal-dark font-body">
                Mode Mock: Gunakan kode OTP <span className="font-mono font-bold">123456</span>.
              </div>

              {error && (
                <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-body font-medium flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleResetPassword} className="space-y-4">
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

                <FormField label="Kata Sandi Baru" required>
                  <Input
                    type="password"
                    placeholder="Minimal 8 karakter"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="h-12"
                  />
                </FormField>

                <FormField label="Konfirmasi Kata Sandi Baru" required>
                  <Input
                    type="password"
                    placeholder="Ulangi kata sandi baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="h-12"
                  />
                </FormField>

                <div className="pt-2 grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    shape="rounded"
                    size="lg"
                    onClick={() => {
                      setError(null);
                      setStep("request");
                    }}
                  >
                    Ganti Email
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    shape="rounded"
                    size="lg"
                    isLoading={isLoading}
                  >
                    Simpan Sandi
                  </Button>
                </div>
              </form>
            </>
          )}

          {step === "done" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="font-display text-2xl font-bold text-teal-dark">
                Kata Sandi Diperbarui
              </h2>
              <p className="text-sm text-slate-600 font-body">
                {infoMessage || "Password berhasil direset. Silakan login kembali."}
              </p>
              <Link
                href="/login"
                className="inline-flex w-full items-center justify-center rounded-2xl bg-[#133539] hover:bg-[#1f646b] text-white px-6 py-3 text-sm font-semibold transition-colors"
              >
                Masuk Sekarang
              </Link>
            </div>
          )}
        </div>

        <div className="text-xs text-slate-400 text-center lg:text-left">
          &copy; 2026 AniMedix Healthcare
        </div>
      </div>
    </div>
  );
}

