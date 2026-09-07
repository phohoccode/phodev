"use client";

import { useId, useRef, useState } from "react";
import {
  CheckCircle2,
  FileArchive,
  FileText,
  FileUp,
  ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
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
  maxSizeBytes?: number;
  required?: boolean;
  selectLabel?: string;
  changeLabel?: string;
  removeLabel?: string;
  className?: string;
};

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  const formatter = new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 1,
  });
  if (size < 1024 * 1024) return `${formatter.format(size / 1024)} KB`;
  return `${formatter.format(size / (1024 * 1024))} MB`;
}

function fileExtension(fileName: string) {
  const index = fileName.lastIndexOf(".");
  return index <= 0 ? "" : fileName.slice(index).toLowerCase();
}

function fileTypeLabel(file: File) {
  if (file.type === "application/pdf" || fileExtension(file.name) === ".pdf") {
    return "PDF";
  }
  if (file.type.startsWith("image/") || fileExtension(file.name)) {
    return fileExtension(file.name).replace(".", "").toUpperCase() || "ẢNH";
  }
  return "TỆP";
}

function validateFile(file: File, accept?: string, maxSizeBytes?: number) {
  if (file.size <= 0) return "Tệp rỗng hoặc không hợp lệ.";
  if (maxSizeBytes && file.size > maxSizeBytes) {
    return `Tệp vượt quá dung lượng ${formatFileSize(maxSizeBytes)}.`;
  }

  const accepted = (accept ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (accepted.length === 0) return "";

  const extension = fileExtension(file.name);
  const mimeAccepted = accepted.some((value) => {
    if (value.endsWith("/*")) return file.type.startsWith(value.slice(0, -1));
    return value.includes("/") && value === file.type.toLowerCase();
  });
  const extensionAccepted = accepted.some(
    (value) => value.startsWith(".") && value === extension,
  );
  const hasMimeRules = accepted.some((value) => value.includes("/"));
  const hasExtensionRules = accepted.some((value) => value.startsWith("."));

  if (
    (hasMimeRules && !mimeAccepted) ||
    (hasExtensionRules && !extensionAccepted)
  ) {
    return "Định dạng tệp không hợp lệ. Vui lòng chọn tệp được hỗ trợ.";
  }

  return "";
}

function getFileName(value?: File | string | null) {
  if (!value) return "Chưa chọn tệp";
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
  maxSizeBytes,
  required,
  selectLabel = "Chọn tệp",
  changeLabel = "Đổi tệp",
  removeLabel = "Xóa tệp",
  className,
}: FileUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState("");
  const hasValue = Boolean(value);
  const hasUploadedValue = typeof value === "string" && value.length > 0;
  const visibleError = localError || error;
  const fileName = getFileName(value);
  const selectedFile = value instanceof File ? value : null;
  const Icon = selectedFile
    ? selectedFile.type.startsWith("image/")
      ? ImageIcon
      : selectedFile.type === "application/pdf" || fileExtension(selectedFile.name) === ".pdf"
        ? FileText
        : FileArchive
    : accept?.includes("image")
      ? ImageIcon
      : FileArchive;

  function handleSelect(file: File | null) {
    setLocalError("");

    if (!file) {
      onChange(null);
      return;
    }

    const validationError = validateFile(file, accept, maxSizeBytes);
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
        {required ? <span aria-hidden="true"> *</span> : null}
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
            <Icon aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-black text-black" title={fileName}>
              {fileName}
            </p>
            <p className="mt-1 text-xs font-semibold text-muted">
              {selectedFile
                ? `${fileTypeLabel(selectedFile)} • ${formatFileSize(selectedFile.size)}`
                : isUploading
                ? "Đang tải lên..."
                : visibleError
                  ? "Tải lên thất bại"
                  : hasUploadedValue
                    ? "Tải lên thành công"
                    : hasValue
                      ? "Đã chọn tệp"
                    : helperText}
            </p>
          </div>
        </div>

        {visibleError ? (
          <p
            id={`${inputId}-error`}
            className="flex items-start gap-2 break-words text-sm font-black text-black"
          >
            <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            {visibleError}
          </p>
        ) : hasValue ? (
          <p className="flex items-start gap-2 text-sm font-black text-black">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Tệp đã sẵn sàng
          </p>
        ) : null}

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="hidden"
          disabled={disabled || isUploading}
          required={required && !hasValue}
          aria-required={required}
          aria-invalid={Boolean(visibleError)}
          aria-describedby={visibleError ? `${inputId}-error` : undefined}
          onChange={(event) => handleSelect(event.target.files?.[0] ?? null)}
        />

        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            className={cn(
              "inline-flex h-11 min-w-0 items-center justify-center gap-2 border-2 border-black bg-acid px-3 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface hover:shadow-brutal disabled:cursor-not-allowed disabled:opacity-60",
              !hasValue && "sm:col-span-2",
              neo.focus,
            )}
            disabled={disabled || isUploading}
            onClick={() => inputRef.current?.click()}
          >
            {isUploading ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
            ) : hasValue ? (
              <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
            ) : (
              <FileUp aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{hasValue ? changeLabel : selectLabel}</span>
          </button>
          {hasValue ? (
            <button
              type="button"
              className={cn(
                "inline-flex h-11 min-w-0 items-center justify-center gap-2 border-2 border-black bg-surface px-3 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-punch hover:shadow-brutal disabled:cursor-not-allowed disabled:opacity-60",
                neo.focus,
              )}
              disabled={disabled || isUploading}
              aria-label={`${removeLabel}${selectedFile ? ` ${selectedFile.name}` : ""}`}
              onClick={() => handleSelect(null)}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="truncate">{removeLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
