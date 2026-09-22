"use client";

import { ImagePlus, Loader2, Send, Zap } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChatImagePreview } from "./chat-image-preview";
import type { QuickReply } from "@/types/chat";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 10;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ChatInput({
  disabled,
  onSend,
  onError,
  onTyping,
  quickReplies = [],
  shake = false,
  uploadProgress = null,
}: {
  disabled?: boolean;
  onSend: (payload: { text: string; images: File[] }) => Promise<void>;
  onError: (message: string) => void;
  onTyping?: () => void;
  quickReplies?: QuickReply[];
  shake?: boolean;
  uploadProgress?: number | null;
}) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const canSend = Boolean(text.trim() || images.length > 0) && !disabled;
  const hasQuickReplies = quickReplies.length > 0;

  function selectImages(fileList?: FileList | null) {
    if (!fileList?.length) return;

    const selected = Array.from(fileList);
    const validImages: File[] = [];
    const errors: string[] = [];

    for (const file of selected) {
      if (!IMAGE_TYPES.includes(file.type)) {
        errors.push(`${file.name}: định dạng không hợp lệ.`);
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`${file.name}: vượt quá 5MB.`);
        continue;
      }

      validImages.push(file);
    }

    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      errors.push(`Chỉ được chọn tối đa ${MAX_IMAGES} ảnh.`);
    } else {
      const nextImages = validImages.slice(0, remainingSlots);
      if (validImages.length > remainingSlots) {
        errors.push(`Chỉ thêm được ${remainingSlots} ảnh nữa.`);
      }
      setImages((current) => [...current, ...nextImages]);
    }

    if (errors.length > 0) {
      onError(errors.slice(0, 3).join(" "));
    }

    if (inputRef.current) inputRef.current.value = "";
  }

  function removeImage(index: number) {
    setImages((current) => {
      const nextImages = current.filter(
        (_, imageIndex) => imageIndex !== index,
      );
      if (nextImages.length === 0 && inputRef.current) {
        inputRef.current.value = "";
      }
      return nextImages;
    });
  }

  function useQuickReply(reply: QuickReply) {
    setText(reply.content);
    setQuickReplyOpen(false);
    onTyping?.();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSend) return;
    try {
      await onSend({ text, images });
      setText("");
      setImages([]);
      setQuickReplyOpen(false);
      if (inputRef.current) inputRef.current.value = "";
    } catch {
      // Parent keeps the toast/error state; keep the draft intact.
    }
  }

  return (
    <form
      onSubmit={submit}
      className="shrink-0 border-t-2 border-black bg-paper p-3 sm:p-4"
    >
      {images.length > 0 ? (
        <div className="mb-3">
          <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-8 2xl:grid-cols-10">
            {images.map((image, index) => (
              <ChatImagePreview
                key={`${image.name}-${image.size}-${index}`}
                file={image}
                onRemove={() => removeImage(index)}
                className="!w-full"
              />
            ))}
          </div>
          {uploadProgress !== null ? (
            <div className="mt-2 border-2 border-black bg-white p-1 shadow-brutal-sm">
              <div
                className="h-2 bg-acid transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
              <p className="mt-1 text-xs font-black uppercase text-black">
                Đang tải ảnh lên {uploadProgress}%
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="relative mb-3">
        <div className="overflow-x-auto pb-1">
          <div className="flex min-w-max gap-2">
            <button
              type="button"
              className="inline-flex h-12 items-center justify-center gap-2 border-2 border-black bg-white px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => inputRef.current?.click()}
              disabled={disabled}
            >
              <ImagePlus aria-hidden="true" className="h-4 w-4" />
              Ảnh
            </button>
            {hasQuickReplies ? (
              <button
                type="button"
                className="inline-flex h-12 items-center justify-center gap-2 border-2 border-black bg-white px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:bg-acid disabled:cursor-not-allowed disabled:opacity-60"
                disabled={disabled}
                onClick={() => setQuickReplyOpen((current) => !current)}
              >
                <Zap aria-hidden="true" className="h-4 w-4" />
                Tin nhắn mẫu
              </button>
            ) : null}
          </div>
        </div>
        {hasQuickReplies ? (
          <div
            className={`absolute bottom-full left-0 z-30 mb-2 w-[min(22rem,calc(100vw-2rem))] origin-bottom-left border-2 border-black bg-white p-2 shadow-[4px_4px_0_#000] transition duration-150 ${
              quickReplyOpen
                ? "pointer-events-auto scale-100 opacity-100"
                : "pointer-events-none scale-95 opacity-0"
            }`}
          >
            <div className="max-h-72 overflow-y-auto">
              {quickReplies.map((reply) => (
                <button
                  key={reply.id}
                  type="button"
                  className="block w-full border-2 border-transparent px-3 py-2 text-left transition hover:border-black hover:bg-acid"
                  onClick={() => useQuickReply(reply)}
                >
                  <span className="block truncate text-xs font-black uppercase text-black">
                    {reply.title}
                  </span>
                  <span className="mt-1 line-clamp-2 break-words text-xs font-semibold text-muted">
                    {reply.content}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(event) => selectImages(event.target.files)}
        />
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            onTyping?.();
          }}
          rows={1}
          placeholder="Nhập tin nhắn..."
          className={`min-h-12 resize-none border-2 border-black bg-white px-3 py-2 text-sm font-semibold leading-6 shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid ${
            shake ? "animate-[chat-shake_300ms_ease-in-out]" : ""
          }`}
          disabled={disabled}
        />
        <Button type="submit" variant="yellow" disabled={!canSend}>
          {disabled ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <Send aria-hidden="true" className="h-4 w-4" />
          )}
          {disabled ? "Đang gửi..." : "Gửi"}
        </Button>
      </div>
    </form>
  );
}
