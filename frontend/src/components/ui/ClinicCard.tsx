import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import Badge from "./Badge";
import Button from "./Button";
import Avatar from "./Avatar";
import { MapPin, Star, Navigation, ArrowUpRight } from "lucide-react";

export interface ActiveDoctor {
  name: string;
  specialization: string;
  schedule: string;
  avatarUrl?: string;
}

export interface ClinicCardProps {
  id: string;
  name: string;
  address: string;
  isOpen: boolean;
  distanceKm?: number;
  rating: number;
  reviewCount?: number;
  openSchedule: string;
  services: string;
  activeDoctor?: ActiveDoctor;
  mapNavUrl?: string;
  detailHref?: string;
  className?: string;
}

export default function ClinicCard({
  name,
  address,
  isOpen,
  distanceKm,
  rating,
  reviewCount,
  openSchedule,
  services,
  activeDoctor,
  mapNavUrl,
  detailHref,
  className,
}: ClinicCardProps) {
  return (
    <div
      className={cn(
        "bg-surface-card border border-slate-200/85 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] hover:shadow-[0_8px_24px_-4px_rgba(19,53,57,0.08)] hover:border-slate-300/90 transition-all duration-200 flex flex-col gap-5",
        className
      )}
    >
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Badge variant={isOpen ? "success" : "danger"} size="sm" shape="pill" showDot>
            {isOpen ? "Buka Hari Ini" : "Tutup"}
          </Badge>
          {distanceKm !== undefined && (
            <span className="text-xs font-semibold text-slate-500 font-body tabular-nums">
              {String(distanceKm).replace(".", ",")} km dari Anda
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 font-body tabular-nums">
          <Star className="w-3.5 h-3.5 fill-amber-400 stroke-amber-500" />
          <span>
            {String(rating).replace(".", ",")}
            {reviewCount !== undefined && (
              <span className="text-slate-400 font-normal"> ({reviewCount} ulasan)</span>
            )}
          </span>
        </div>
      </div>

      {/* Main Content: Info & Map Box */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Left Info Column (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div>
            <h4 className="font-display font-bold text-lg sm:text-xl text-teal-dark tracking-tight">
              {name}
            </h4>
            <div className="flex items-start gap-1.5 text-xs text-slate-500 font-body mt-1">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-teal-accent mt-0.5" />
              <span>{address}</span>
            </div>
          </div>

          <div className="space-y-1.5 text-xs font-body text-slate-600 pt-1">
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-1.5">
              <span className="text-slate-400 font-medium">Jadwal Buka</span>
              <span className="font-semibold text-teal-dark text-right">{openSchedule}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-100 pb-1.5">
              <span className="text-slate-400 font-medium">Layanan</span>
              <span className="font-semibold text-teal-dark text-right">{services}</span>
            </div>
          </div>

          {activeDoctor && (
            <div className="mt-1 p-3 bg-teal-tint/60 border border-teal-accent/20 rounded-xl flex items-center gap-3">
              <Avatar
                src={activeDoctor.avatarUrl}
                name={activeDoctor.name}
                size="md"
                colorPreset="teal"
              />
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-semibold text-teal-base tracking-wider">
                  Praktik Dokter Aktif
                </span>
                <span className="font-display font-bold text-sm text-teal-dark">
                  {activeDoctor.name}
                </span>
                <span className="text-xs text-slate-500 font-body">
                  {activeDoctor.specialization} • {activeDoctor.schedule}
                </span>
              </div>
            </div>
          )}

          {detailHref && (
            <Link
              href={detailHref}
              className="self-start mt-1 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-teal-dark hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              Lihat Detail Klinik
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          )}
        </div>

        {/* Right Map Navigation Box (5 cols) */}
        <div className="lg:col-span-5 bg-slate-50/80 border border-slate-200/80 rounded-xl p-5 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-dark flex items-center justify-center text-teal-accent shadow-xs">
            <Navigation className="w-5 h-5 stroke-[2]" />
          </div>

          <div>
            <h5 className="font-display font-bold text-sm text-teal-dark">
              Peta Lokasi Klinik
            </h5>
            <p className="text-xs text-slate-500 font-body mt-0.5">
              Buka petunjuk arah langsung di Google Maps
            </p>
          </div>

          <Button
            variant="teal"
            shape="rounded"
            size="sm"
            className="w-full text-xs mt-1"
            onClick={() => {
              if (mapNavUrl) {
                window.open(mapNavUrl, "_blank");
              } else {
                window.open(
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${name} ${address}`
                  )}`,
                  "_blank"
                );
              }
            }}
          >
            Buka Rute Navigasi
          </Button>
        </div>
      </div>
    </div>
  );
}
