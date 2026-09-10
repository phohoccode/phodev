import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SwitchProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "children" | "onClick" | "role" | "type"
  > {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  showStateLabel?: boolean;
  onLabel?: ReactNode;
  offLabel?: ReactNode;
}

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  showStateLabel = true,
  className,
  onLabel = "Bật",
  offLabel = "Tắt",
  ...props
}: SwitchProps) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onCheckedChange(!checked);
      }}
      className={cn(
        "inline-flex min-h-11 shrink-0 self-start items-center gap-2 text-xs font-black uppercase focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative h-[30px] w-14 shrink-0 border-2 border-black shadow-brutal-sm transition-colors duration-150 motion-reduce:transition-none",
          checked ? "bg-grass" : "bg-acid",
        )}
      >
        <span
          className={cn(
            "absolute left-[3px] top-[3px] h-5 w-5 border-2 border-black bg-white transition-transform duration-150 motion-reduce:transition-none",
            checked ? "translate-x-[26px]" : "translate-x-0",
          )}
        />
      </span>
      {showStateLabel ? (
        <span className="hidden w-8 text-left sm:inline-block">
          {checked ? onLabel : offLabel}
        </span>
      ) : null}
    </button>
  );
}
