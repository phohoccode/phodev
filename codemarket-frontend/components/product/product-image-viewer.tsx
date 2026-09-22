"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { mediaUrl } from "@/lib/constants";
import type { ProductImage } from "@/types/product";

type ProductImageViewerProps = {
  images: ProductImage[];
  title: string;
  activeIndex: number;
  open: boolean;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

export function ProductImageViewer({
  images,
  title,
  activeIndex,
  open,
  onClose,
  onIndexChange,
}: ProductImageViewerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const imageCount = images.length;
  const currentImage = images[activeIndex];
  const hasMultipleImages = imageCount > 1;

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocusedRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (!hasMultipleImages) return;

      if (event.key === "ArrowLeft" && activeIndex > 0) {
        event.preventDefault();
        onIndexChange(activeIndex - 1);
      }

      if (event.key === "ArrowRight" && activeIndex < imageCount - 1) {
        event.preventDefault();
        onIndexChange(activeIndex + 1);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, hasMultipleImages, imageCount, onClose, onIndexChange, open]);

  if (!open || !currentImage || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex h-[100dvh] w-screen min-h-0 min-w-0 flex-col overflow-hidden bg-black/90 p-2 sm:p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh sản phẩm"
      onClick={onClose}
    >
      <button
        ref={closeButtonRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        className="absolute right-[max(0.5rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] z-30 grid h-11 w-11 place-items-center border-2 border-black bg-white/90 text-black shadow-brutal-sm backdrop-blur-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid md:right-5 md:top-5 md:h-12 md:w-12"
        aria-label="Đóng trình xem ảnh"
      >
        <X aria-hidden="true" className="h-5 w-5 md:h-6 md:w-6" />
      </button>

      <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center md:px-16">
        {hasMultipleImages ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onIndexChange(activeIndex - 1);
            }}
            disabled={activeIndex === 0}
            className="absolute left-1 top-1/2 z-20 hidden h-12 w-12 -translate-y-1/2 place-items-center border-2 border-black bg-white/90 text-black shadow-brutal-sm backdrop-blur-sm transition hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid disabled:cursor-not-allowed disabled:opacity-30 md:grid"
            aria-label="Ảnh trước"
          >
            <ChevronLeft aria-hidden="true" className="h-6 w-6" />
          </button>
        ) : null}

        <img
          src={mediaUrl(currentImage.url)}
          alt={currentImage.alt || title}
          className="block h-auto max-h-full w-auto max-w-full cursor-default object-contain"
          loading="eager"
          decoding="async"
          draggable={false}
          onClick={(event) => event.stopPropagation()}
        />

        {hasMultipleImages ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onIndexChange(activeIndex + 1);
            }}
            disabled={activeIndex === imageCount - 1}
            className="absolute right-1 top-1/2 z-20 hidden h-12 w-12 -translate-y-1/2 place-items-center border-2 border-black bg-white/90 text-black shadow-brutal-sm backdrop-blur-sm transition hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid disabled:cursor-not-allowed disabled:opacity-30 md:grid"
            aria-label="Ảnh tiếp theo"
          >
            <ChevronRight aria-hidden="true" className="h-6 w-6" />
          </button>
        ) : null}
      </div>

      {hasMultipleImages ? (
        <div
          className="z-20 mb-[env(safe-area-inset-bottom)] mt-2 grid h-11 shrink-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 md:absolute md:bottom-5 md:left-1/2 md:mb-0 md:mt-0 md:block md:h-auto md:-translate-x-1/2"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onIndexChange(activeIndex - 1)}
            disabled={activeIndex === 0}
            className="grid h-11 w-11 place-items-center border-2 border-black bg-white/90 text-black shadow-brutal-sm backdrop-blur-sm transition hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid disabled:cursor-not-allowed disabled:opacity-30 md:hidden"
            aria-label="Ảnh trước"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>

          <p
            className="justify-self-center border-2 border-black bg-white/90 px-2.5 py-1 text-xs font-black tabular-nums text-black shadow-brutal-sm backdrop-blur-sm md:px-3 md:text-sm"
            aria-live="polite"
          >
            {activeIndex + 1} / {imageCount}
          </p>

          <button
            type="button"
            onClick={() => onIndexChange(activeIndex + 1)}
            disabled={activeIndex === imageCount - 1}
            className="grid h-11 w-11 place-items-center border-2 border-black bg-white/90 text-black shadow-brutal-sm backdrop-blur-sm transition hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid disabled:cursor-not-allowed disabled:opacity-30 md:hidden"
            aria-label="Ảnh tiếp theo"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
