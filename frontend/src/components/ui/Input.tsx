"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  leftIcon?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", error, leftIcon, ...props }, ref) => {
    const [showPassword, setShowPassword] = React.useState(false);
    const isPasswordType = type === "password";

    const actualType = isPasswordType
      ? showPassword
        ? "text"
        : "password"
      : type;

    return (
      <div className="relative w-full">
        {leftIcon && (
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          type={actualType}
          className={cn(
            "w-full h-11 px-4 py-2.5 rounded-xl bg-white border border-border-hairline text-teal-dark placeholder:text-slate-400 font-body text-sm sm:text-[15px] transition-colors duration-150 focus:outline-none focus:border-teal-accent focus:ring-2 focus:ring-teal-accent/15 disabled:bg-slate-50 disabled:text-slate-400",
            leftIcon && "pl-10.5",
            isPasswordType && "pr-11",
            error && "border-semantic-error ring-2 ring-semantic-error/15 bg-red-50/30",
            className
          )}
          {...props}
        />
        {isPasswordType && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-teal-dark p-1 cursor-pointer transition-colors"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export default Input;
