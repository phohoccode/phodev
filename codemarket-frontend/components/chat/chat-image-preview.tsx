"use client";

import { X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { ImageWithLoading } from "@/components/ui/image-with-loading";

export function ChatImagePreview({
  file,
  onRemove,
  className,
}: {
  file: File;
  className?: string;
  onRemove: () => void;
}) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);

  useEffect(() => {
    return () => URL.revokeObjectURL(url);
  }, [url]);

  return (
    <div
      className={`group relative w-32 overflow-hidden border-2 border-black bg-white shadow-brutal-sm ${className || ""}`}
    >
      <ImageWithLoading
        src={url}
        alt={file.name}
        wrapperClassName="h-24 w-full"
        className="h-24 w-full object-cover"
      />
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-1 top-1 z-30 grid h-8 w-8 place-items-center border-2 border-black bg-punch text-black opacity-100 shadow-[2px_2px_0_#000] transition duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-white hover:shadow-[3px_3px_0_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none focus:outline-none focus-visible:ring-4 focus-visible:ring-acid sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        aria-label="Xóa ảnh đã chọn"
        title="Xóa ảnh"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
      <p className="truncate border-t-2 border-black px-2 py-1 text-[11px] font-black uppercase">
        {file.name}
      </p>
    </div>
  );
}
