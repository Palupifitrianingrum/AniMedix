"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BackButtonProps {
  /** Tujuan jika halaman dibuka langsung lewat URL (tanpa riwayat). */
  fallbackUrl: string;
  label?: string;
  className?: string;
}

/** Tombol "Kembali" seragam berbentuk ikon <. */
export default function BackButton({ fallbackUrl, label = "Kembali", className }: BackButtonProps) {
  const router = useRouter();

  const handleClick = () => {
    if (window.history.length > 1) router.back();
    else router.push(fallbackUrl);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-hairline bg-white text-teal-dark transition-colors hover:bg-slate-50 cursor-pointer",
        className
      )}
    >
      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
