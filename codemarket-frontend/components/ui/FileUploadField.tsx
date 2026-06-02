"use client";

import { useId, useRef, useState } from "react";
import { CheckCircle2, FileArchive, ImageIcon, Upload, XCircle } from "lucide-react";
import { cn, neo } from "@/lib/utils";

type FileUploadFieldProps = {
  label: string;
  accept?: string;
  value?: File | string | null;
  onChange: (file: File | null) => void;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  isUploading?: boolean;
  className?: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function validateFile(file: File, accept?: string) {
  const normalizedAccept = accept?.toLowerCase() ?? "";
  const fileName = file.name.toLowerCase();

  if (normalizedAccept.includes("image/") && !IMAGE_TYPES.includes(file.type)) {
    return "Định dạng file không hợp lệ";
  }

  if (
    (normalizedAccept.includes(".zip") || normalizedAccept.includes(".rar")) &&
    !fileName.endsWith(".zip") &&
    !fileName.endsWith(".rar")
  ) {
    return "Định dạng file không hợp lệ";
  }

  return "";
}

function getFileName(value?: File | string | null) {
  if (!value) return "Chưa chọn file";
  if (value instanceof File) return value.name;
  return value.split("/").pop() || value;
}

export function FileUploadField({
  label,
  accept,
  value,
  onChange,
  helperText,
  error,
  disabled,
  isUploading,
  className,
}: FileUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState("");
  const hasValue = Boolean(value);
  const hasUploadedValue = typeof value === "string" && value.length > 0;
  const visibleError = error || localError;
  const fileName = getFileName(value);
  const Icon = accept?.includes("image") ? ImageIcon : FileArchive;

  function handleSelect(file: File | null) {
    setLocalError("");

    if (!file) {
      onChange(null);
      return;
    }

    const validationError = validateFile(file, accept);
    if (validationError) {
      setLocalError(validationError);
      onChange(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    onChange(file);
  }

  return (
    <div className={cn("grid h-full gap-2", className)}>
      <label htmlFor={inputId} className="neo-label">
        {label}
      </label>

      <div
        className={cn(
          "grid min-h-44 content-between gap-4 border-2 border-black bg-white p-4 shadow-brutal-sm transition",
          "hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal",
          visibleError ? "bg-punch/30" : hasValue ? "bg-paper" : "bg-white",
          disabled ? "cursor-not-allowed opacity-60" : "",
        )}
        aria-invalid={Boolean(visibleError)}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-black bg-acid shadow-brutal-sm">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-black text-black" title={fileName}>
              {fileName}
            </p>
            <p className="mt-1 text-xs font-semibold text-muted">
              {isUploading
                ? "Đang tải lên..."
                : visibleError
                  ? "Upload thất bại"
                  : hasUploadedValue
                    ? "Upload thành công"
                    : hasValue
                      ? "Đã chọn file"
                    : helperText}
            </p>
          </div>
        </div>

        {visibleError ? (
          <p className="flex items-start gap-2 break-words text-sm font-black text-black">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {visibleError}
          </p>
        ) : hasValue ? (
          <p className="flex items-start gap-2 text-sm font-black text-black">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            File đã sẵn sàng
          </p>
        ) : null}

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="hidden"
          disabled={disabled || isUploading}
          aria-invalid={Boolean(visibleError)}
          onChange={(event) => handleSelect(event.target.files?.[0] ?? null)}
        />

        <button
          type="button"
          className={cn(
            "inline-flex h-11 w-full items-center justify-center gap-2 border-2 border-black bg-acid px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface hover:shadow-brutal disabled:cursor-not-allowed disabled:opacity-60",
            neo.focus,
          )}
          disabled={disabled || isUploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          {hasValue ? "Đổi file" : "Chọn file"}
        </button>
      </div>
    </div>
  );
}
