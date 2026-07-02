"use client";

import { ImagePlus, Send, Zap } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChatImagePreview } from "./chat-image-preview";
import type { QuickReply } from "@/types/chat";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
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
  onSend: (payload: { text: string; image: File | null }) => Promise<void>;
  onError: (message: string) => void;
  onTyping?: () => void;
  quickReplies?: QuickReply[];
  shake?: boolean;
  uploadProgress?: number | null;
}) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const canSend = Boolean(text.trim() || image) && !disabled;
  const hasQuickReplies = quickReplies.length > 0;

  function selectImage(file?: File) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      onError("Ảnh tin nhắn chỉ hỗ trợ JPG, PNG hoặc WEBP.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onError("Ảnh tin nhắn không được vượt quá 5MB.");
      return;
    }
    setImage(file);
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
      await onSend({ text, image });
      setText("");
      setImage(null);
      setQuickReplyOpen(false);
      if (inputRef.current) inputRef.current.value = "";
    } catch {
      // Parent keeps the toast/error state; keep the draft intact.
    }
  }

  return (
    <form
      onSubmit={submit}
      className="border-t-2 border-black bg-paper p-3 sm:p-4"
    >
      {image ? (
        <div className="mb-3">
          <ChatImagePreview
            file={image}
            onRemove={() => {
              setImage(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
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
      <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <button
            type="button"
            className="inline-flex h-12 items-center justify-center gap-2 border-2 border-black bg-white px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            <ImagePlus className="h-4 w-4" />
            Ảnh
          </button>
          {hasQuickReplies ? (
            <div className="relative">
              <button
                type="button"
                className="inline-flex h-12 items-center justify-center gap-2 border-2 border-black bg-white px-4 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid disabled:cursor-not-allowed disabled:opacity-60"
                disabled={disabled}
                onClick={() => setQuickReplyOpen((current) => !current)}
              >
                <Zap className="h-4 w-4" />
                Tin nhắn mẫu
              </button>
              <div
                className={`absolute bottom-14 left-0 z-30 w-[min(22rem,88vw)] origin-bottom-left border-2 border-black bg-white p-2 shadow-[4px_4px_0_#000] transition duration-150 ${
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
            </div>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(event) => selectImage(event.target.files?.[0])}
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
          <Send className="h-4 w-4" />
          {disabled ? "Đang gửi..." : "Gửi"}
        </Button>
      </div>
    </form>
  );
}
