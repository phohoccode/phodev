"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect } from "react";
import { Button } from "./button";
import { VI } from "@/lib/i18n/vi";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  title: string;
  children: React.ReactNode;
  size?:
    | "sm"
    | "md"
    | "lg"
    | "xl"
    | "2xl"
    | "3xl"
    | "4xl"
    | "5xl"
    | "6xl"
    | "7xl";
  onClose: () => void;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  lockBodyScroll?: boolean;
}

export function Dialog({
  open,
  title,
  size = "md",
  children,
  onClose,
  closeOnBackdrop = false,
  closeOnEscape = false,
  lockBodyScroll = false,
}: DialogProps) {
  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const previousOverflow = document.body.style.overflow;
    if (lockBodyScroll) document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (closeOnEscape && event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (lockBodyScroll) document.body.style.overflow = previousOverflow;
    };
  }, [closeOnEscape, lockBodyScroll, onClose, open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] overflow-y-auto bg-black/45 p-3 sm:p-4"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="flex min-h-full items-center justify-center"
        onMouseDown={(event) => {
          if (closeOnBackdrop && event.target === event.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onMouseDown={(event) => event.stopPropagation()}
          className={cn(
            "flex max-h-[calc(100dvh-1.5rem)] min-w-0 w-full flex-col border-2 border-black bg-white p-4 shadow-brutal-lg sm:max-h-[calc(100dvh-2rem)] sm:p-5",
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
          <div className="flex shrink-0 items-center justify-between gap-4 border-b-2 border-black pb-3">
            <h2 className="text-lg font-black uppercase text-black sm:text-xl">
              {title}
            </h2>

            <button
              type="button"
              onClick={onClose}
              className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-surface text-black shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch"
              aria-label={VI.COMMON.CLOSE}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto py-5">{children}</div>

          <div className="shrink-0 border-t-2 border-black pt-4">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={onClose}
            >
              {VI.COMMON.CLOSE}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
