import * as React from "react";
import Link from "next/link";
import LogoMark from "@/components/layout/LogoMark";

export default function Footer() {
  return (
    <footer className="w-full bg-[#133539] text-[#cbd5e1] mt-auto border-t border-white/10 pt-20 pb-12">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-16 border-b border-white/10">
          <div className="md:col-span-5 flex flex-col gap-5">
            <div className="flex items-center gap-2.5">
              <LogoMark className="w-8 h-8 rounded-lg" />
              <span className="font-display text-xl font-semibold tracking-[-0.03em] text-[#f8fafc]">
                AniMedix
              </span>
            </div>
            <p className="font-body text-sm text-[#64748b] max-w-sm leading-relaxed">
              Platform ekosistem kesehatan hewan &amp; ternak terpadu di
              Indonesia. Menghubungkan peternak dengan skrining AI, dokter hewan
              berizin, dan direktori klinik terdekat.
            </p>
          </div>

          <div className="md:col-span-3 flex flex-col gap-3">
            <h5 className="font-body text-xs tracking-wider uppercase text-[#64748b] font-medium">
              Layanan
            </h5>
            <ul className="space-y-2.5 text-sm font-body text-[#cbd5e1]">
              <li>
                <Link
                  href="/scan"
                  className="hover:text-white transition-colors"
                >
                  AI Scanner Penyakit
                </Link>
              </li>
              <li>
                <Link
                  href="/dokter"
                  className="hover:text-white transition-colors"
                >
                  Konsultasi Dokter Hewan
                </Link>
              </li>
              <li>
                <Link
                  href="/klinik"
                  className="hover:text-white transition-colors"
                >
                  Direktori Klinik Terdekat
                </Link>
              </li>
              <li>
                <Link
                  href="/komunitas"
                  className="hover:text-white transition-colors"
                >
                  Forum Peternak Nusantara
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 flex flex-col gap-3">
            <h5 className="font-body text-xs tracking-wider uppercase text-[#64748b] font-medium">
              Informasi
            </h5>
            <ul className="space-y-2.5 text-sm font-body text-[#cbd5e1]">
              <li>
                <Link
                  href="/blog"
                  className="hover:text-white transition-colors"
                >
                  Blog Edukasi Peternakan
                </Link>
              </li>
              <li>
                <Link
                  href="/bantuan"
                  className="hover:text-white transition-colors"
                >
                  Pusat Bantuan
                </Link>
              </li>
              <li>
                <a
                  href="mailto:support@animedix.id"
                  className="hover:text-white transition-colors"
                >
                  support@animedix.id
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-body text-[#64748b]">
          <p>&copy; 2026 AniMedix Healthcare. All rights reserved.</p>
          <p>
            Dirancang untuk Kesehatan &amp; Produktivitas Peternakan Indonesia.
          </p>
        </div>
      </div>
    </footer>
  );
}
