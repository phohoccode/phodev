"use client";

import { FileText, ImageIcon, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import {
  DISPUTE_ATTACHMENT_ACCEPT,
  DISPUTE_ATTACHMENT_MAX_FILES,
  formatAttachmentSize,
  validateDisputeAttachmentSelection,
} from "@/lib/dispute-attachments";

type DisputeAttachmentPickerProps = {
  files: File[];
  onChange: (files: File[]) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
};

function SelectedImage({ file }: { file: File }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const nextUrl = URL.createObjectURL(file);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  return (
    <ImageWithLoading
      src={url}
      alt=""
      wrapperClassName="h-14 w-14 shrink-0 border-2 border-black"
      className="h-full w-full object-cover"
      fallbackContent={<ImageIcon aria-hidden="true" className="h-5 w-5" />}
    />
  );
}

export function DisputeAttachmentPicker({
  files,
  onChange,
  onError,
  disabled = false,
}: DisputeAttachmentPickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState("");

  function selectFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const result = validateDisputeAttachmentSelection(
      files,
      Array.from(fileList),
    );
    const nextError = result.errors.slice(0, 3).join(" ");
    setLocalError(nextError);
    if (nextError) onError?.(nextError);
    if (result.accepted.length > 0) onChange([...files, ...result.accepted]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeFile(index: number) {
    onChange(files.filter((_, fileIndex) => fileIndex !== index));
    setLocalError("");
  }

  return (
    <div className="flex w-full min-w-0 max-w-full gap-3 flex-col items-start">
      <div className="min-w-0 max-w-full">
        <label htmlFor={inputId} className="text-sm font-black uppercase">
          Đính kèm bằng chứng
        </label>
        <p className="mt-1 text-sm font-semibold text-muted [overflow-wrap:anywhere]">
          Bạn có thể đính kèm ảnh hoặc tài liệu hỗ trợ cho tranh chấp. Tối đa{" "}
          {DISPUTE_ATTACHMENT_MAX_FILES} tệp, 10 MB mỗi tệp.
        </p>
      </div>
      <button
        type="button"
        disabled={disabled || files.length >= DISPUTE_ATTACHMENT_MAX_FILES}
        onClick={() => inputRef.current?.click()}
        className="inline-flex min-h-11 whitespace-nowrap items-center justify-center gap-2 border-2 border-black bg-paper px-4 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid hover:shadow-brutal disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Paperclip aria-hidden="true" className="h-4 w-4 shrink-0" />
        Chọn tệp ({files.length}/{DISPUTE_ATTACHMENT_MAX_FILES})
      </button>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        hidden
        multiple
        accept={DISPUTE_ATTACHMENT_ACCEPT}
        disabled={disabled || files.length >= DISPUTE_ATTACHMENT_MAX_FILES}
        onChange={(event) => selectFiles(event.target.files)}
      />

      {localError ? (
        <p
          role="alert"
          className="break-words text-sm font-bold text-red-700 [overflow-wrap:anywhere]"
        >
          {localError}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="grid w-full min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
              className="flex w-full min-w-0 max-w-full items-center gap-3 overflow-hidden border-2 border-black bg-white p-2 shadow-brutal-sm"
            >
              {file.type.startsWith("image/") ? (
                <SelectedImage file={file} />
              ) : (
                <span className="grid h-14 w-14 shrink-0 place-items-center border-2 border-black bg-acid">
                  <FileText aria-hidden="true" className="h-6 w-6" />
                </span>
              )}
              <div className="min-w-0 max-w-full flex-1 overflow-hidden">
                <p
                  className="line-clamp-2 break-words text-sm font-black [overflow-wrap:anywhere]"
                  title={file.name}
                >
                  {file.name}
                </p>
                <p className="text-xs font-semibold text-muted">
                  {formatAttachmentSize(file.size)}
                </p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeFile(index)}
                aria-label={`Bỏ tệp ${file.name}`}
                className="grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-punch shadow-brutal-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
