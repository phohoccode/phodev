"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn, neo } from "@/lib/utils";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export function PasswordInput({ className, disabled, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative min-w-0">
      <input
        {...props}
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={cn("neo-input pr-12", className)}
      />
      <button
        type="button"
        className={cn(
          "absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center border-2 border-black bg-paper text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-[calc(50%+2px)] hover:bg-acid disabled:cursor-not-allowed disabled:opacity-60",
          neo.focus,
        )}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? (
          <EyeOff aria-hidden="true" className="h-4 w-4" />
        ) : (
          <Eye aria-hidden="true" className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}
