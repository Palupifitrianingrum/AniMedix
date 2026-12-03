import * as React from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "teal" | "coral" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  shape?: "pill" | "rounded";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      shape = "pill",
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium tracking-tight transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-accent focus-visible:ring-offset-2 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 select-none";

    const variantStyles = {
      primary:
        "bg-olive-base text-white hover:bg-olive-dark",
      teal: "bg-teal-base text-white hover:bg-teal-dark",
      coral:
        "bg-coral-accent text-white hover:bg-coral-soft",
      outline:
        "border border-border-hairline bg-white text-teal-dark hover:bg-slate-50 hover:border-slate-300",
      danger:
        "bg-semantic-error text-white hover:bg-red-700",
      ghost:
        "bg-transparent text-teal-dark hover:bg-teal-tint/60",
    };

    const sizeStyles = {
      sm: "text-xs sm:text-sm px-4 py-2 gap-1.5",
      md: "text-sm sm:text-[15px] px-5 py-2.5 gap-2",
      lg: "text-sm sm:text-base px-7 py-3.5 gap-2.5",
    };

    const shapeStyles = {
      pill: "rounded-full",
      rounded: "rounded-xl",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          shapeStyles[shape],
          className
        )}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-current" />
        ) : (
          leftIcon
        )}
        {children}
        {!isLoading && rightIcon}
      </button>
    );
  }
);

Button.displayName = "Button";

export default Button;
