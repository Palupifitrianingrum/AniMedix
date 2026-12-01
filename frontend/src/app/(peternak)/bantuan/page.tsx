"use client";

import * as React from "react";
import {
  ChevronDown,
  MessageCircle,
  PhoneCall,
} from "lucide-react";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export default function HelpPage() {
  const [openIds, setOpenIds] = React.useState<string[]>(["faq-1"]);

  const toggleFaq = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const faqs: FaqItem[] = [
    {
      id: "faq-1",
      question: "Bagaimana cara kerja AI Scan Ternak?",
      answer:
        "Sistem membandingkan foto gejala fisik dengan ribuan database penyakit ternak untuk memberikan dugaan awal.",
    },
    {
      id: "faq-2",
      question: "Berapa lama batas waktu chat konsultasi dokter?",
      answer:
        "Satu sesi percakapan dokter berdurasi 30 menit terhitung setelah pembayaran terverifikasi.",
    },
    {
      id: "faq-3",
      question: "Bagaimana cara mendaftarkan ternak baru ke profil saya?",
      answer:
        "Buka menu Daftar Ternak di bilah samping, tekan tombol '+ Tambah Hewan (Add)', lalu isi data eartag ID, ras ternak, usia, serta riwayat vaksinasi awal.",
    },
    {
      id: "faq-4",
      question: "Apakah hasil analisis AI menggantikan diagnosis dokter hewan resmi?",
      answer:
        "Hasil AI Vision berfungsi sebagai skrining awal dan pertolongan pertama di kandang. Untuk penanganan obat keras atau injeksi antibiotik, peternak disarankan melakukan konfirmasi dengan dokter hewan berizin di platform.",
    },
    {
      id: "faq-5",
      question: "Bagaimana cara melakukan pembayaran reservasi konsultasi dokter?",
      answer:
        "Pembayaran mendukung QRIS otomatis (GoPay, OVO, Dana, ShopeePay), transfer Virtual Account (BCA, Mandiri, BRI, BNI), dan konfirmasi instan 24/7.",
    },
  ];

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-4xl sm:text-5xl text-teal-dark tracking-tight">
          Pusat Bantuan
        </h1>
        <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-1">
          Pusat bantuan informasi, panduan fitur aplikasi, dan kontak layanan darurat
        </p>
      </div>

      {/* Main Container Card */}
      <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-10 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col gap-3">
        {faqs.map((faq) => {
          const isOpen = openIds.includes(faq.id);
          return (
            <div
              key={faq.id}
              className="rounded-2xl border border-slate-200/90 bg-slate-50/60 hover:bg-white hover:border-teal-accent/50 transition-all duration-200 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleFaq(faq.id)}
                className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 cursor-pointer"
              >
                <h3 className="font-display text-base sm:text-lg text-teal-dark leading-snug">
                  {faq.question}
                </h3>

                <div
                  className={`p-1.5 rounded-full bg-slate-100 text-slate-500 shrink-0 transition-transform duration-200 ${
                    isOpen ? "rotate-180 text-teal-base" : ""
                  }`}
                >
                  <ChevronDown className="w-4 h-4" />
                </div>
              </button>

              {isOpen && (
                <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-0">
                  <p className="text-xs sm:text-sm font-body text-slate-600 leading-relaxed border-t border-slate-200/70 pt-3">
                    {faq.answer}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Customer Care Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#173e35] to-[#2d6948] p-6 sm:p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-xs flex items-center justify-center text-white shrink-0">
            <PhoneCall className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h4 className="font-display text-xl text-white">
              Butuh Pendampingan Darurat Ternak?
            </h4>
            <p className="text-xs sm:text-sm font-body text-emerald-100 font-semibold mt-0.5">
              Layanan siaga tanggap darurat wabah PMK dan konsultasi dokter hewan via WhatsApp.
            </p>
          </div>
        </div>

        <a
          href="https://wa.me/6281234567890?text=Halo%20AniMedix%20saya%20butuh%20bantuan%20ternak"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-[#84a34b] hover:bg-[#72913b] text-white px-5 py-3 rounded-2xl font-body font-bold text-xs sm:text-sm shadow-sm transition-all hover:scale-105 shrink-0"
        >
          <MessageCircle className="w-4 h-4 fill-white" />
          <span>Hubungi Tim Siaga</span>
        </a>
      </div>
    </div>
  );
}
