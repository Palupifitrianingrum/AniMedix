import type { Metadata } from "next";
import { Jua, Jaldi, JetBrains_Mono, Instrument_Serif } from "next/font/google";
import QueryProvider from "@/components/providers/QueryProvider";
import "./globals.css";

const jua = Jua({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jua",
  display: "swap",
});

const jaldi = Jaldi({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-jaldi",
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
  title: "AniMedix - Manajemen Kesehatan Hewan & Ternak Terpadu",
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
      className={`${jua.variable} ${jaldi.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body bg-surface-bg text-teal-dark">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
