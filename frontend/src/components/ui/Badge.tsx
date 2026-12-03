import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "success"
    | "danger"
    | "warning"
    | "teal"
    | "olive"
    | "neutral"
    | "id-tag";
  shape?: "pill" | "rounded";
  size?: "sm" | "md";
  showDot?: boolean;
}

export default function Badge({
  className,
  variant = "neutral",
  shape = "pill",
  size = "md",
  showDot = false,
  children,
  ...props
}: BadgeProps) {
  const variantStyles = {
    success: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
    danger: "bg-rose-50 text-rose-700 border border-rose-200/80",
    warning: "bg-amber-50 text-amber-800 border border-amber-200/80",
    teal: "bg-teal-tint text-teal-base border border-teal-accent/25",
    olive: "bg-olive-wash text-olive-dark border border-olive-base/25",
    neutral: "bg-slate-100 text-slate-700 border border-slate-200/80",
    "id-tag": "bg-teal-dark text-white font-mono tabular-nums border border-teal-dark",
  };

  const dotColors = {
    success: "bg-emerald-500",
    danger: "bg-rose-500",
    warning: "bg-amber-500",
    teal: "bg-teal-accent",
    olive: "bg-olive-base",
    neutral: "bg-slate-400",
    "id-tag": "bg-teal-accent",
  };

  const sizeStyles = {
    sm: "text-xs px-2.5 py-0.5 gap-1.5",
    md: "text-xs sm:text-sm px-3 py-1 gap-1.5",
  };

  const shapeStyles = {
    pill: "rounded-full",
    rounded: "rounded-md",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center font-semibold tracking-tight select-none",
        variantStyles[variant],
        sizeStyles[size],
        shapeStyles[shape],
        className
      )}
      {...props}
    >
      {showDot && (
        <span
          className={cn("w-1.5 h-1.5 rounded-full shrink-0", dotColors[variant])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
