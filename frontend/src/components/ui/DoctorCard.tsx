import * as React from "react";
import { cn } from "@/lib/utils";
import Avatar from "./Avatar";
import Badge from "./Badge";
import Button from "./Button";
import { Star } from "lucide-react";

export interface DoctorCardProps {
  id: string;
  name: string;
  specialization: string;
  rating: number;
  experienceYears: number;
  consultationCount?: number;
  fee: number;
  isOnline: boolean;
  avatarUrl?: string;
  colorPreset?: "teal" | "olive" | "neutral" | "amber";
  onConsult?: (id: string) => void;
  className?: string;
}

export default function DoctorCard({
  id,
  name,
  specialization,
  rating,
  experienceYears,
  consultationCount,
  fee,
  isOnline,
  avatarUrl,
  colorPreset = "olive",
  onConsult,
  className,
}: DoctorCardProps) {
  const formattedFee = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(fee);

  return (
    <div
      className={cn(
        "bg-surface-card border border-slate-200/85 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] hover:shadow-[0_8px_24px_-4px_rgba(19,53,57,0.08)] hover:border-slate-300/90 transition-all duration-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-5",
        className
      )}
    >
      {/* Left: Avatar & Doctor Info */}
      <div className="flex items-start md:items-center gap-4 flex-1">
        <Avatar
          src={avatarUrl}
          name={name}
          size="xl"
          status={isOnline ? "online" : "offline"}
          colorPreset={colorPreset}
          className="shrink-0"
        />

        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display font-bold text-lg text-teal-dark tracking-tight">
              {name}
            </h4>
            <Badge
              variant={isOnline ? "success" : "neutral"}
              size="sm"
              shape="pill"
              showDot
            >
              {isOnline ? "Online" : "Offline"}
            </Badge>
          </div>

          <p className="text-teal-base font-body font-semibold text-sm">
            {specialization}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs font-body text-slate-500 font-medium mt-0.5 tabular-nums">
            <span className="flex items-center gap-1 text-amber-600 font-semibold">
              <Star className="w-3.5 h-3.5 fill-amber-400 stroke-amber-500" />
              {rating.toFixed(2)}
            </span>
            <span className="text-slate-300">•</span>
            <span>{experienceYears} Tahun Pengalaman</span>
            {consultationCount !== undefined && (
              <>
                <span className="text-slate-300">•</span>
                <span>{consultationCount.toLocaleString("id-ID")}+ Konsultasi</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right: Fee & Action Button */}
      <div className="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto shrink-0 gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
        <div className="text-left md:text-right">
          <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold font-body">
            Biaya Konsultasi
          </span>
          <span className="font-display font-bold text-xl text-teal-dark tabular-nums">
            {formattedFee}
          </span>
        </div>

        <Button
          variant="primary"
          shape="rounded"
          size="sm"
          className="px-5 py-2.5 text-sm"
          disabled={!isOnline}
          title={isOnline ? undefined : "Dokter sedang offline"}
          onClick={() => onConsult && onConsult(id)}
        >
          {isOnline ? "Konsultasi Sekarang" : "Sedang Offline"}
        </Button>
      </div>
    </div>
  );
}
