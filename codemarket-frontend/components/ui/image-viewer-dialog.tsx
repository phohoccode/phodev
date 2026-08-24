"use client";

import { ImageOff } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { ImageWithLoading } from "@/components/ui/image-with-loading";

type ImageViewerDialogProps = {
  open: boolean;
  src?: string | null;
  alt?: string;
  title?: string;
  onClose: () => void;
  onError?: () => void;
};

export function ImageViewerDialog({
  open,
  src,
  alt = "Ảnh xem trước",
  title = "Xem ảnh",
  onClose,
  onError,
}: ImageViewerDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      size="3xl"
      onClose={onClose}
      closeOnBackdrop
      closeOnEscape
      lockBodyScroll
    >
      {src ? (
        <ImageWithLoading
          src={src}
          loading="eager"
          decoding="async"
          wrapperClassName="grid max-h-[68dvh] min-h-48 w-full max-w-full place-items-center overflow-hidden border-2 border-black bg-paper"
          alt={alt}
          className="block max-h-[68dvh] h-auto w-auto max-w-full object-contain"
          fallbackContent={
            <span className="grid gap-2 p-4 text-center font-bold">
              <ImageOff aria-hidden="true" className="mx-auto h-7 w-7" />
              Không thể tải ảnh.
            </span>
          }
          onError={onError}
        />
      ) : null}
    </Dialog>
  );
}
