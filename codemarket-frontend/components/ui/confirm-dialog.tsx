"use client";

import { Loader2, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "danger";
  loading?: boolean;
  loadingText?: string;
  confirmIcon?: ReactNode;
  children?: ReactNode;
  zIndex?: number;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = "Xác nhận",
  cancelText = "Hủy",
  variant = "default",
  loading = false,
  loadingText = "Đang xác nhận...",
  confirmIcon,
  children,
  zIndex,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const loadingRef = useRef(loading);
  const onCloseRef = useRef(onClose);
  loadingRef.current = loading;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => cancelRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!loadingRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      const previousFocus = previousFocusRef.current;
      window.requestAnimationFrame(() => {
        if (previousFocus?.isConnected) previousFocus.focus();
      });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/45 p-3 sm:p-4"
      style={zIndex ? { zIndex } : undefined}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div
        className="flex min-h-full items-center justify-center"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !loading) onClose();
        }}
      >
        <div
          ref={dialogRef}
          className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl min-w-0 flex-col border-2 border-black bg-white p-4 shadow-brutal-lg sm:max-h-[calc(100dvh-2rem)] sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          onMouseDown={(event) => event.stopPropagation()}
        >
        <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="break-words text-lg font-black uppercase text-black sm:text-xl"
            >
              {title}
            </h2>
            <p
              id={descriptionId}
              className="mt-2 break-words text-left text-sm font-semibold leading-6 text-muted"
            >
              {description}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={loading}
            className="h-10 w-10 shrink-0 px-0"
            aria-label="Đóng"
          >
            <X aria-hidden="true" className="h-5 w-5 shrink-0" />
          </Button>
        </div>

        {children ? (
          <div className="mt-4 min-h-0 overflow-y-auto break-words pr-1.5">
            {children}
          </div>
        ) : null}

        <div className="mt-5 grid shrink-0 gap-3 sm:grid-cols-2">
          <Button
            ref={cancelRef}
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={loading}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={variant === "danger" ? "pink" : "yellow"}
            onClick={onConfirm}
            disabled={loading}
            className={cn(variant === "danger" && "bg-punch")}
          >
            {loading ? (
              <>
                <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
                {loadingText}
              </>
            ) : (
              <>
                {confirmIcon}
                {confirmText}
              </>
            )}
          </Button>
        </div>
        </div>
      </div>
    </div>
  );
}
