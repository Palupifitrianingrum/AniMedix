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
    <div className="min-h-screen bg-[#f8fafc] text-[#133539] font-body flex flex-col">
      {/* Header */}
      <header className="w-full border-b border-[#e2e8f0] bg-[#f8fafc]/95 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-body font-medium text-[#475569] hover:text-[#133539] transition-colors py-2 px-3 rounded-full hover:bg-[#f0fdfa]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </Link>

          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="font-[family-name:var(--font-editorial)] uppercase text-2xl tracking-[-0.02em] text-[#133539] leading-none">
              AniMedix
            </span>
            <span className="text-[10px] uppercase tracking-[0.12em] text-[#1f646b] font-mono font-medium flex items-center gap-1 border-l border-[#cbd5e1] pl-2.5">
              <Sparkles className="w-3 h-3" /> Vision AI
            </span>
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
