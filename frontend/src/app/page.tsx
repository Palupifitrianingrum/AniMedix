"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar, Footer, MobileNav } from "@/components/layout";
import { useAuthStore } from "@/store/useAuthStore";
import { getAccessToken } from "@/lib/api";
import { Avatar, Badge } from "@/components/ui";
import { getFeaturedArticles, formatArticleDate } from "@/data/blog";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ScanLine,
  Stethoscope,
  MapPin,
  FolderKanban,
  Users,
  CheckCircle2,
  Clock,
} from "lucide-react";

type ServiceKey = "scan" | "dokter" | "rekam" | "klinik" | "komunitas";

const HERO_IMAGES = [
  "/images/hero-animedix.jpg",
  "/images/2h-media-wexjs4FRyw8-unsplash.jpg",
  "/images/anthony-camp-Azobfog6Wu0-unsplash.jpg",
  "/images/ben-moreland-8wWpDF4Av-Y-unsplash.jpg",
  "/images/brianna-sanders-g82y7lmqS2U-unsplash.jpg",
  "/images/casey-lovegrove-qnMt-wmXwy8-unsplash.jpg",
  "/images/egor-myznik-a7VG3Jrl2Lg-unsplash.jpg",
  "/images/fynn-ast-jDwFxWp435c-unsplash.jpg",
  "/images/hari-nandakumar-lXUTFlJ4LxE-unsplash.jpg",
  "/images/jorge-salvador-u7iF8aj9Wvc-unsplash.jpg",
  "/images/lucas-van-oort-HKcg3inB_4k-unsplash.jpg",
  "/images/milo-weiler-mMRi4rf92D4-unsplash.jpg",
  "/images/rafael-peier-9LSHJcVxG8s-unsplash.jpg",
  "/images/sebastian-pena-lambarri-YV593oyMKmo-unsplash.jpg",
  "/images/vid-erzen-qYHj8eSZUeQ-unsplash.jpg",
];

export default function LandingPage() {
  const router = useRouter();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const [heroIndex, setHeroIndex] = React.useState(0);
  const [activeService, setActiveService] = React.useState<ServiceKey>("scan");
  const [openFaqIndex, setOpenFaqIndex] = React.useState<number | null>(0);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_IMAGES.length);
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const services: {
    key: ServiceKey;
    title: string;
    summary: string;
    href: string;
    cta: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: "scan",
      title: "AI Camera Scan",
      summary:
        "Pindai gejala luar ternak seperti penyakit kuku, mulut berbusa, atau lesi kulit. Algoritma mengidentifikasi indikasi awal dalam hitungan detik.",
      href: "/scan",
      cta: "Buka Scanner",
      icon: ScanLine,
    },
    {
      key: "dokter",
      title: "Konsultasi Dokter Hewan",
      summary:
        "Terhubung langsung via obrolan teks selama 30 menit bersama dokter hewan teregistrasi (SIP aktif) dengan pembayaran QRIS otomatis.",
      href: "/dokter",
      cta: "Pilih Dokter",
      icon: Stethoscope,
    },
    {
      key: "rekam",
      title: "Rekam Medis Per Ternak",
      summary:
        "Catat seluruh kawanan sapi, kambing, dan domba dengan ID unik, riwayat vaksinasi, bobot harian, serta hasil pemeriksaan sebelumnya.",
      href: "/ternak",
      cta: "Lihat Daftar Ternak",
      icon: FolderKanban,
    },
    {
      key: "klinik",
      title: "Direktori Klinik Terdekat",
      summary:
        "Temukan Puskeswan dan klinik hewan hingga tingkat kecamatan lengkap dengan jadwal dokter jaga dan rute navigasi peta.",
      href: "/klinik",
      cta: "Cari Klinik",
      icon: MapPin,
    },
    {
      key: "komunitas",
      title: "Forum Komunitas Peternak",
      summary:
        "Diskusikan manajemen kandang, formulasi silase pakan, dan pencegahan wabah bersama peternak senior di seluruh Indonesia.",
      href: "/komunitas",
      cta: "Buka Forum",
      icon: Users,
    },
  ];

  const articles = getFeaturedArticles();

  const testimonials = [
    {
      quote:
        "Kambing Etawa saya sempat lemas dan mengeluarkan busa setelah makan rumput basah. Begitu saya foto pakai fitur Scan, langsung dihubungkan ke drh. Palupi. Alhamdulillah tertolong tepat waktu.",
      name: "Prabowo Subianto",
      role: "Peternak Kambing • Bogor",
      colorPreset: "olive" as const,
    },
    {
      quote:
        "Filter klinik terdekat sangat berguna untuk daerah pelosok Sleman. Pas indukan sapi mau melahirkan tengah malam, saya langsung dapat nomor kontak darurat dokter hewan yang buka 24 jam.",
      name: "Haji Slamet",
      role: "Peternak Sapi Limosin • Magelang",
      colorPreset: "teal" as const,
    },
    {
      quote:
        "Fitur komunitasnya ramai dan suportif. Banyak peternak senior yang membagikan resep silase fermentasi murah meriah yang ampuh menaikkan bobot harian cempe.",
      name: "Rina Wulandari",
      role: "Peternak Domba Garut • Bandung Barat",
      colorPreset: "amber" as const,
    },
  ];

  const faqs = [
    {
      question: "Apakah hasil AI Camera Scan bisa menggantikan resep dokter?",
      answer:
        "Tidak. AI Camera Scan dirancang untuk skrining awal cepat dan rekomendasi pertolongan pertama darurat. Untuk diagnosa definitif dan resep obat khusus (seperti antibiotik injeksi), Anda dapat meneruskan hasil scan langsung ke dokter hewan terverifikasi melalui fitur Tanya Dokter.",
    },
    {
      question: "Bagaimana sistem pembayaran konsultasi dokter?",
      answer:
        "Pembayaran dilakukan secara praktis melalui QRIS terintegrasi (mendukung BCA, Mandiri, BRI, GoPay, OVO, Dana, dan ShopeePay). Sesi konsultasi berdurasi 30 menit langsung aktif seketika setelah pembayaran terkonfirmasi otomatis.",
    },
    {
      question: "Apakah saya bisa mendaftarkan lebih dari satu hewan ternak?",
      answer:
        "Tentu saja. Anda dapat mendaftarkan seluruh kawanan ternak (sapi potong, perah, kambing, domba) tanpa batas jumlah di fitur Animal List. Setiap ternak memiliki rekam medis digital masing-masing yang dapat dipantau perkembangannya.",
    },
  ];

  const currentService = services.find((s) => s.key === activeService) || services[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-[#133539]">
      <Navbar variant="titan" />

      {/* 1. Full-Bleed TITAN-Style Editorial Hero Carousel */}
      <section className="relative min-h-screen w-full flex flex-col justify-end overflow-hidden bg-[#133539] text-[#f8fafc]">
        {/* Background Editorial Photographs Carousel (auto-advance every 2s) */}
        {HERO_IMAGES.map((src, idx) => (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={src}
            src={src}
            alt="Dokumentasi kesehatan ternak dan dokter hewan AniMedix"
            aria-hidden={idx !== heroIndex}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
              idx === heroIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        {/* Bottom-Left Corner Anchored Editorial Copy & Pills */}
        <div className="relative z-10 w-full px-6 sm:px-10 lg:px-14 pb-10 sm:pb-14 pt-40">
          <div className="max-w-md space-y-4 drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)]">
            <h1 className="font-display text-xl sm:text-2xl font-normal tracking-[-0.02em] leading-snug text-[#f8fafc]">
              Platform kesehatan ternak
              <br />
              untuk peternak modern.
            </h1>

            <p className="font-body text-sm sm:text-[15px] text-[#cbd5e1] leading-relaxed">
              Deteksi gejala awal via kamera AI, konsultasi dokter hewan
              berizin, dan rekam medis kawanan.
              <br />
              Semua dalam satu tempat.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/scan"
                onClick={(e) => {
                  if (!isLoggedIn || !getAccessToken()) {
                    e.preventDefault();
                    router.push("/login");
                  }
                }}
                className="inline-flex items-center justify-center rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-6 py-2.5 text-sm font-medium transition-colors shadow-sm"
              >
                Mulai Scan AI
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quiet Proof & Metrics Band */}
      <section className="bg-[#f8fafc] py-20 lg:py-28 border-b border-[#e2e8f0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <p className="font-display text-2xl sm:text-3xl lg:text-4xl font-normal tracking-[-0.025em] leading-snug text-[#133539] max-w-3xl">
            Kami membangun infrastruktur klinis bagi peternak Indonesia, mulai
            dari skrining visual di kandang hingga rujukan dokter hewan spesialis.
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 mt-14 pt-10 border-t border-[#e2e8f0] tabular-nums">
            <div>
              <div className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#133539]">
                15.000+
              </div>
              <p className="text-sm text-[#475569] mt-1.5">Ternak Terpantau</p>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#133539]">
                350+
              </div>
              <p className="text-sm text-[#475569] mt-1.5">Dokter Hewan Aktif</p>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-teal-base">
                96,4%
              </div>
              <p className="text-sm text-[#475569] mt-1.5">Akurasi Skrining AI</p>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#133539]">
                24/7
              </div>
              <p className="text-sm text-[#475569] mt-1.5">Akses Triase Darurat</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Interactive Service Showcase (Titan-style Accordion + Live Preview) */}
      <section id="fitur" className="bg-[#f0fdfa] py-24 lg:py-32 border-b border-[#e2e8f0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-14">
            <h2 className="font-display text-3xl sm:text-5xl font-normal tracking-[-0.03em] leading-[1.08] text-[#133539]">
              Kesehatan ternak, <br />
              dikelola menyeluruh.
            </h2>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#133539] hover:text-teal-base transition-colors"
            >
              <span>Buka Portal Peternak</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left: Interactive Hairline Accordion (5 cols) */}
            <div className="lg:col-span-5 divide-y divide-[#cbd5e1] border-t border-b border-[#cbd5e1]">
              {services.map((srv) => {
                const isActive = srv.key === activeService;
                return (
                  <div key={srv.key}>
                    <button
                      type="button"
                      onClick={() => setActiveService(srv.key)}
                      className="w-full py-5 text-left flex items-center justify-between gap-4 cursor-pointer group"
                    >
                      <span
                        className={`font-display text-xl sm:text-2xl font-normal tracking-tight transition-colors ${
                          isActive
                            ? "text-[#133539]"
                            : "text-[#64748b] group-hover:text-[#133539]"
                        }`}
                      >
                        {srv.title}
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 transition-all ${
                          isActive
                            ? "text-[#133539] translate-x-0"
                            : "text-[#64748b] opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0"
                        }`}
                      />
                    </button>
                    {isActive && (
                      <div className="pb-6 pr-4 space-y-4">
                        <p className="font-body text-sm text-[#475569] leading-relaxed">
                          {srv.summary}
                        </p>
                        <Link
                          href={srv.href}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-base hover:text-[#133539] transition-colors"
                        >
                          <span>{srv.cta}</span>
                          <ArrowUpRight className="w-4 h-4" />
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: Minimalist Live Product Preview Panel (7 cols) */}
            <div className="lg:col-span-7">
              <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-2xl p-6 sm:p-8 min-h-[380px] flex flex-col justify-between">
                <div className="flex items-center justify-between pb-4 border-b border-[#e2e8f0]">
                  <div className="flex items-center gap-2.5">
                    <currentService.icon className="w-4 h-4 text-teal-base" />
                    <span className="font-mono text-xs uppercase tracking-wider text-[#475569]">
                      {currentService.title}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[#64748b]">AniMedix OS</span>
                </div>

                {activeService === "scan" && (
                  <div className="my-6 space-y-5">
                    <div className="rounded-xl bg-[#133539] text-[#f8fafc] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="font-mono text-[11px] text-[#64748b] uppercase">
                          Specimen • KMB-001
                        </span>
                        <h3 className="font-display text-2xl font-normal mt-1">
                          Penyakit Kudis (Skabies)
                        </h3>
                        <p className="text-xs text-[#cbd5e1] mt-1">
                          Akurasi model 94,2% • Risiko Rendah
                        </p>
                      </div>
                      <Badge variant="success" size="sm">
                        Teridentifikasi
                      </Badge>
                    </div>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Protokol awal: Isolasi kambing yang bergejala, bersihkan
                      kandang secara menyeluruh, dan konsultasikan dosis
                      ivermectin ke dokter hewan.
                    </p>
                  </div>
                )}

                {activeService === "dokter" && (
                  <div className="my-6 space-y-5">
                    <div className="flex items-center justify-between p-5 rounded-xl bg-[#f0fdfa] border border-[#e2e8f0]">
                      <div className="flex items-center gap-3.5">
                        <Avatar name="Palupi Fitria" size="lg" status="online" colorPreset="olive" />
                        <div>
                          <h3 className="font-display text-lg font-medium text-[#133539]">
                            drh. Palupi Fitria
                          </h3>
                          <p className="text-xs text-[#475569]">
                            Spesialis Ruminansia • 8 Tahun Pengalaman
                          </p>
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="text-xs text-[#64748b] block">Sesi 30m</span>
                        <span className="font-display text-lg font-medium text-[#133539]">
                          Rp 35.000
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#475569]">
                      <Clock className="w-4 h-4 text-teal-base" />
                      <span>Aktivasi instan setelah pembayaran QRIS terverifikasi</span>
                    </div>
                  </div>
                )}

                {activeService === "rekam" && (
                  <div className="my-6 divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-xl overflow-hidden">
                    {[
                      { id: "KMB-001", name: "Si Bimo", detail: "Etawa • 74 Kg", status: "Sehat" },
                      { id: "SP-002", name: "Si Loreng", detail: "Limosin • 650 Kg", status: "Jadwal Vaksin" },
                      { id: "SP-003", name: "Si Manis", detail: "FH • 22 L/Hari", status: "Produksi Baik" },
                    ].map((row) => (
                      <div key={row.id} className="px-4 py-3.5 flex items-center justify-between text-sm">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-[#475569]">{row.id}</span>
                          <span className="font-medium text-[#133539]">{row.name}</span>
                          <span className="text-xs text-[#64748b] hidden sm:inline">{row.detail}</span>
                        </div>
                        <span className="text-xs font-medium text-teal-base">{row.status}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeService === "klinik" && (
                  <div className="my-6 p-5 rounded-xl bg-[#f0fdfa] border border-[#e2e8f0] space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-lg font-medium text-[#133539]">
                        Puskeswan Sleman Terpadu
                      </h3>
                      <span className="font-mono text-xs text-teal-base">2,4 km</span>
                    </div>
                    <p className="text-xs text-[#475569]">
                      Jl. Kaliurang KM 12, Depok, Sleman • Buka 08.00 – 20.00 WIB
                    </p>
                    <div className="flex items-center gap-2 text-xs text-olive-dark pt-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Vaksinasi, Inseminasi Buatan, Penanganan Darurat</span>
                    </div>
                  </div>
                )}

                {activeService === "komunitas" && (
                  <div className="my-6 space-y-3">
                    <div className="p-4 rounded-xl bg-[#f0fdfa] border border-[#e2e8f0]">
                      <span className="text-xs text-teal-base font-medium">Diskusi Terkini</span>
                      <h3 className="font-display text-base font-medium text-[#133539] mt-1">
                        Formula Silase Jagung untuk Menambah Bobot Cempe
                      </h3>
                      <p className="text-xs text-[#475569] mt-1">
                        18 tanggapan dari peternak &amp; dokter hewan terverifikasi
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-[#e2e8f0] flex items-center justify-between">
                  <span className="text-xs text-[#64748b]">
                    Terintegrasi dengan akun peternak Anda
                  </span>
                  <Link
                    href={currentService.href}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#133539] text-[#f8fafc] hover:bg-[#1f646b] px-4 py-2 text-xs font-medium transition-colors"
                  >
                    <span>{currentService.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Editorial 3-Step Story */}
      <section className="bg-[#f8fafc] py-24 lg:py-32 border-b border-[#e2e8f0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-[-0.03em] text-[#133539] mb-14 max-w-2xl">
            Tiga langkah terukur saat mendapati tanda sakit pada ternak.
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pt-10 border-t border-[#e2e8f0]">
            {[
              {
                num: "01",
                title: "Foto & Pindai Gejala",
                desc: "Arahkan kamera ke area tubuh hewan yang bermasalah (mata, kuku, mulut, atau kulit) atau unggah foto dari galeri.",
              },
              {
                num: "02",
                title: "Dapatkan Analisis Instan",
                desc: "Model AI mendeteksi kemungkinan penyakit, tingkat risiko, serta langkah pertolongan pertama yang aman.",
              },
              {
                num: "03",
                title: "Konsultasikan ke Dokter",
                desc: "Teruskan riwayat hasil scan ke dokter hewan spesialis untuk peresepan obat atau rujukan kunjungan kandang.",
              },
            ].map((step) => (
              <div key={step.num} className="space-y-3">
                <span className="font-mono text-xs text-[#64748b] block">
                  {step.num}
                </span>
                <h3 className="font-display text-xl font-medium text-[#133539]">
                  {step.title}
                </h3>
                <p className="font-body text-sm text-[#475569] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Minimal Editorial Blog List */}
      <section id="blog" className="bg-[#f0fdfa] py-24 border-b border-[#e2e8f0]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-[-0.03em] text-[#133539]">
              Panduan &amp; Riset Lapangan
            </h2>
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#133539] hover:text-teal-base transition-colors"
            >
              <span>Semua Artikel</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="divide-y divide-[#cbd5e1] border-t border-b border-[#cbd5e1]">
            {articles.map((article) => (
              <Link
                key={article.slug}
                href={`/blog/${article.slug}`}
                className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group hover:bg-[#f8fafc]/60 px-2 -mx-2 rounded-xl transition-colors"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-3 text-xs text-[#64748b] tabular-nums">
                    <span className="font-medium text-teal-base">{article.category}</span>
                    <span>•</span>
                    <span>{formatArticleDate(article.date)}</span>
                    <span>•</span>
                    <span>{article.readMinutes} menit baca</span>
                  </div>
                  <h3 className="font-display text-xl font-medium text-[#133539] group-hover:text-teal-base transition-colors">
                    {article.title}
                  </h3>
                </div>
                <ArrowUpRight className="w-5 h-5 text-[#64748b] group-hover:text-[#133539] shrink-0 transition-colors" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Testimonials & Hairline FAQ */}
      <section className="bg-[#f8fafc] py-24 lg:py-32">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-14 items-start">
          {/* Left: Testimonials */}
          <div className="lg:col-span-6 space-y-8">
            <h2 className="font-display text-3xl font-normal tracking-[-0.03em] text-[#133539]">
              Dipercaya Peternak di Lapangan
            </h2>

            <div className="divide-y divide-[#e2e8f0] border-t border-b border-[#e2e8f0]">
              {testimonials.map((t, idx) => (
                <div key={idx} className="py-6 space-y-3">
                  <p className="font-body text-sm sm:text-[15px] text-[#334155] leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div className="flex items-center gap-3 pt-1">
                    <Avatar name={t.name} size="sm" colorPreset={t.colorPreset} />
                    <div className="text-xs">
                      <span className="font-medium text-[#133539] block">{t.name}</span>
                      <span className="text-[#64748b]">{t.role}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Hairline FAQ */}
          <div className="lg:col-span-6 space-y-8">
            <h2 className="font-display text-3xl font-normal tracking-[-0.03em] text-[#133539]">
              Pertanyaan Umum
            </h2>

            <div className="divide-y divide-[#e2e8f0] border-t border-b border-[#e2e8f0]">
              {faqs.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                      }
                      className="w-full py-5 text-left flex items-center justify-between gap-4 font-display text-base sm:text-lg font-medium text-[#133539] cursor-pointer hover:text-teal-base transition-colors"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#64748b] shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#133539]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-5 text-sm font-body text-[#475569] leading-relaxed">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Obsidian Closing CTA */}
      <section className="bg-[#133539] text-[#f8fafc] py-28 text-center border-t border-white/10">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 flex flex-col items-center gap-6">
          <h2 className="font-display text-3xl sm:text-5xl font-normal tracking-[-0.03em] leading-[1.1]">
            Siap merawat kawanan ternak Anda dengan standar klinis?
          </h2>
          <p className="font-body text-base text-[#64748b] max-w-lg">
            Daftar gratis dalam 2 menit dan hubungkan seluruh data ternak Anda
            dengan dokter hewan terpercaya.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/register"
              className="rounded-full bg-[#f8fafc] text-[#133539] hover:bg-[#e2e8f0] px-7 py-3.5 text-sm font-medium transition-colors"
            >
              Mulai Sekarang
            </Link>
            <Link
              href="/dashboard"
              className="rounded-full border border-white/20 text-[#f8fafc] hover:bg-white/10 px-7 py-3.5 text-sm font-medium transition-colors"
            >
              Masuk ke Dashboard
            </Link>
          </div>
        </div>
      </section>

      <Footer />
      <MobileNav />
    </div>
  );
}
