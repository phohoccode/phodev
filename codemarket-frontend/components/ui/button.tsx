import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn, neo } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "yellow" | "pink" | "ghost";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-acid text-black hover:bg-surface",
  secondary: "bg-surface text-black hover:bg-paper",
  yellow: "bg-acid text-black hover:bg-surface",
  pink: "bg-punch text-black hover:bg-surface",
  ghost: "bg-paper text-black hover:bg-surface",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function buttonClassName(
  variant: ButtonVariant = "primary",
  className?: string,
) {
  return cn(
    "inline-flex h-12 max-w-full min-w-0 shrink-0 items-center justify-center gap-2 border-2 border-black px-3 text-center text-xs font-black uppercase leading-tight tracking-wide shadow-brutal transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 sm:text-sm sm:whitespace-nowrap",
    variants[variant],
    neo.focus,
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button({ className, variant = "primary", ...props }, ref) {
    return (
      <button
        ref={ref}
        className={buttonClassName(variant, className)}
        {...props}
      />
    );
  },
);
