import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export default function PageHeader({ title, description, action, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "mb-8 pb-6 border-b border-border-hairline flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-normal leading-[1.12] tracking-[-0.03em] text-teal-dark">
          {title}
        </h1>
        {description && (
          <p className="mt-2 font-body text-sm sm:text-base text-slate-500 max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
