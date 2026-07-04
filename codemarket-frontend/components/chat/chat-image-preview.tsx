"use client";

import { X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { ImageWithLoading } from "@/components/ui/image-with-loading";

export function ChatImagePreview({
  file,
  onRemove,
}: {
  file: File;
  onRemove: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);

  useEffect(() => {
    return () => URL.revokeObjectURL(url);
  }, [url]);

  return (
    <div className="relative w-32 overflow-hidden border-2 border-black bg-white shadow-brutal-sm">
      <ImageWithLoading
        src={url}
        alt={file.name}
        wrapperClassName="h-24 w-full"
        className="h-24 w-full object-cover"
      />
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-1 top-1 grid h-7 w-7 place-items-center border-2 border-black bg-punch shadow-[2px_2px_0_#000]"
        aria-label="Xóa ảnh đã chọn"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="truncate border-t-2 border-black px-2 py-1 text-[11px] font-black uppercase">
        {file.name}
      </p>
    </div>
  );
}
