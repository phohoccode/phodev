"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { VI } from "@/lib/i18n/vi";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  title: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg"| "xl" | "2xl" | "3xl" | "4xl" | "5xl" | "6xl" | "7xl";
  onClose: () => void;
}

export function Dialog({
  open,
  title,
  size = "md",
  children,
  onClose,
}: DialogProps) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] grid place-items-center bg-black/45 p-4">
      <div
        className={cn(
          "w-full border-2 border-black bg-white p-5 shadow-brutal-lg",
          {
            "max-w-sm": size === "sm",
            "max-w-md": size === "md",
            "max-w-lg": size === "lg",
            "max-w-xl": size === "xl",
            "max-w-2xl": size === "2xl",
            "max-w-3xl": size === "3xl",
            "max-w-4xl": size === "4xl",
            "max-w-5xl": size === "5xl",
            "max-w-6xl": size === "6xl",
            "max-w-7xl": size === "7xl",
          },
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-3">
          <h2 className="text-lg font-black uppercase text-black sm:text-xl">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 place-items-center border-2 border-black bg-surface text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch"
            aria-label={VI.COMMON.CLOSE}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="py-5">{children}</div>

        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={onClose}
        >
          {VI.COMMON.CLOSE}
        </Button>
      </div>
    </div>,
    document.body,
  );
}
