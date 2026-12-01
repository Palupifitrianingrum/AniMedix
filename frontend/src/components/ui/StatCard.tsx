import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatCardProps {
  label: string;
  value: string | number;
  variant?: "teal" | "olive" | "orange";
  className?: string;
}

export default function StatCard({
  label,
  value,
  variant = "teal",
  className,
}: StatCardProps) {
  const variantStyles = {
    teal: "bg-teal-tint/70 border-teal-accent/25 text-teal-dark",
    olive: "bg-olive-wash/80 border-olive-base/25 text-olive-dark",
    orange: "bg-orange-50/90 border-coral-accent/25 text-[#9a3e0a]",
  };

  return (
    <div
      className={cn(
        "rounded-2xl border p-5 flex flex-col items-start justify-between gap-1.5 shadow-2xs",
        variantStyles[variant],
        className
      )}
    >
      <span className="text-xs uppercase font-semibold tracking-wider font-body opacity-75">
        {label}
      </span>
      <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
        {value}
      </span>
    </div>
  );
}
