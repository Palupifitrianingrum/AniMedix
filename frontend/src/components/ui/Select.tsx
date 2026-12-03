import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  options: (SelectOption | string)[];
  size?: "md" | "sm";
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, size = "md", ...props }, ref) => (
    <div className="relative w-full">
      <select
        ref={ref}
        className={cn(
          "w-full appearance-none rounded-xl bg-white border border-border-hairline pl-4 pr-10 font-body font-medium text-teal-dark transition-colors duration-150 focus:outline-none focus:border-teal-accent focus:ring-2 focus:ring-teal-accent/15 cursor-pointer",
          size === "md" ? "h-11 text-sm sm:text-[15px]" : "h-9 text-xs sm:text-sm pl-3.5",
          className
        )}
        {...props}
      >
        {options.map((o) => {
          const opt = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          );
        })}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  )
);

Select.displayName = "Select";

export default Select;
