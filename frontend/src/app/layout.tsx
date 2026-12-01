import type { Metadata } from "next";
import { Manrope, Public_Sans, JetBrains_Mono, Instrument_Serif } from "next/font/google";
import QueryProvider from "@/components/providers/QueryProvider";
import "./globals.css";

const manrope = Manrope({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const publicSans = Public_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AniMedix — Manajemen Kesehatan Hewan & Ternak Terpadu",
  description:
    "Platform kesehatan hewan & ternak terpadu dengan skrining kamera AI, konsultasi dokter hewan berizin, dan manajemen rekam medis kawanan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${manrope.variable} ${publicSans.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body bg-surface-bg text-teal-dark">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
