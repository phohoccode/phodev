"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { VI } from "@/lib/i18n/vi";

interface DialogProps {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}

export function Dialog({ open, title, children, onClose }: DialogProps) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] grid place-items-center bg-black/45 p-4">
      <div className="w-full max-w-md border-2 border-black bg-white p-5 shadow-brutal-lg">
        <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-3">
          <h2 className="text-lg font-black uppercase text-black sm:text-xl">{title}</h2>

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
          variant="yellow"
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
