import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Sparkles, PawPrint } from "lucide-react";
import { ToastHost, ConfirmHost } from "@/components/ui";

export const metadata: Metadata = {
  title: "AI Camera Scan — AniMedix",
  description: "Pindai bagian tubuh hewan yang bergejala untuk identifikasi instan menggunakan AniMedix Vision AI.",
};

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-bg text-teal-dark font-body selection:bg-teal-accent selection:text-white flex flex-col">
      {/* Top Clinical Accent Line */}
      <div className="w-full h-1 bg-gradient-to-r from-teal-dark via-teal-base to-olive-base" />

      {/* Header */}
      <header className="w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-body font-semibold text-slate-600 hover:text-teal-dark transition-colors py-2 px-3 rounded-xl hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </Link>

          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-teal-dark flex items-center justify-center text-teal-accent shadow-xs group-hover:bg-teal-base transition-colors">
              <PawPrint className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-lg font-bold tracking-tight text-teal-dark leading-none">
                AniMedix
              </span>
              <span className="text-[10px] uppercase tracking-[0.12em] text-teal-base font-body font-semibold mt-0.5 flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" /> Vision AI Scanner
              </span>
            </div>
          </Link>

          {/* Spacer kanan untuk menjaga keseimbangan posisi logo di tengah */}
          <div className="w-20 hidden sm:block" aria-hidden="true" />
        </div>
      </header>

      {/* Main Focused Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col">
        {children}
      </main>

      {/* Global Hosts for Modals and Toasts */}
      <ToastHost />
      <ConfirmHost />
    </div>
  );
}
