import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, Pin, PinOff, RotateCcw } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/chat";
import { formatChatTime, formatChatTimeTitle } from "@/utils/date";

function getReadStatus(message: ChatMessage) {
  if (message.isRead || message.readAt) return "✓✓ Đã xem";
  return "✓✓ Đã nhận";
}

function getMessageImages(message: ChatMessage) {
  if (message.images?.length) return message.images;
  if (!message.imageUrl) return [];
  return [{ url: message.imageUrl }];
}

type ChatBubbleProps = {
  message: ChatMessage;
  isMine: boolean;
  canRevoke?: boolean;
  canPin?: boolean;
  revoking?: boolean;
  pinning?: boolean;
  onRevoke?: () => void;
  onPin?: () => void;
  onUnpin?: () => void;
};

export const ChatBubble = memo(function ChatBubble({
  message,
  isMine,
  canRevoke = false,
  canPin = false,
  revoking = false,
  pinning = false,
  onRevoke,
  onPin,
  onUnpin,
}: ChatBubbleProps) {
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const isRevoked = Boolean(message.isRevoked);
  const isPinned = Boolean(message.isPinned);
  const hasActions = canRevoke || canPin;
  const images = isRevoked ? [] : getMessageImages(message);

  return (
    <>
      <div
        className={cn("group flex", isMine ? "justify-end" : "justify-start")}
      >
        <div
          className={cn(
            "relative max-w-[min(78vw,34rem)] border-2 border-black p-3 shadow-brutal-sm transition",
            isRevoked ? "bg-paper text-muted" : isMine ? "bg-acid" : "bg-white",
            isPinned && !isRevoked
              ? "ring-2 ring-black shadow-[5px_5px_0_#000]"
              : "",
          )}
        >
          {hasActions ? (
            <MessageActionMenu
              align={isMine ? "right" : "left"}
              disabled={revoking || pinning}
              canRevoke={canRevoke}
              canPin={canPin}
              isPinned={isPinned}
              onRevoke={onRevoke}
              onPin={onPin}
              onUnpin={onUnpin}
            />
          ) : null}

          {isPinned && !isRevoked ? (
            <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-black">
              <Pin aria-hidden="true" className="h-3.5 w-3.5" />
              Tin nhắn ghim
            </p>
          ) : null}

          {isRevoked ? (
            <p className="inline-flex items-center gap-2 text-sm font-bold italic leading-6 text-muted">
              Tin nhắn đã được thu hồi.
            </p>
          ) : message.content ? (
            <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6 text-black">
              {message.content}
            </p>
          ) : null}

          {images.length > 0 ? (
            <div
              className={cn(
                "mt-2 grid gap-1 overflow-hidden",
                images.length === 1 ? "grid-cols-1" : "grid-cols-2",
              )}
            >
              {images.slice(0, 10).map((image, index) => (
                <button
                  key={`${image.url}-${index}`}
                  type="button"
                  className={cn(
                    "block overflow-hidden border-2 border-black bg-white",
                    images.length === 1 ? "max-w-80" : "w-36 sm:w-40",
                  )}
                  onClick={() => setPreviewImage(image.url)}
                >
                  <ImageWithLoading
                    src={image.url}
                    loading="lazy"
                    decoding="async"
                    wrapperClassName={
                      images.length === 1
                        ? "h-56 w-full"
                        : "h-28 w-full sm:h-32"
                    }
                    alt={`Ảnh trong tin nhắn ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-right text-[10px] font-black uppercase text-muted">
            <span title={formatChatTimeTitle(message.createdAt)}>
              {formatChatTime(message.createdAt)}
            </span>
            {isMine ? <span>{getReadStatus(message)}</span> : null}
          </div>
        </div>
      </div>

      <Dialog
        open={Boolean(previewImage)}
        title="Xem ảnh"
        onClose={() => setPreviewImage(null)}
        size="3xl"
      >
        {previewImage ? (
          <ImageWithLoading
            src={previewImage}
            loading="lazy"
            decoding="async"
            wrapperClassName="max-h-[70vh] w-full border-2 border-black"
            alt="Ảnh trong tin nhắn"
            className="max-h-[70vh] w-full object-contain"
          />
        ) : null}
      </Dialog>
    </>
  );
}, areChatBubblePropsEqual);

function areChatBubblePropsEqual(
  previous: ChatBubbleProps,
  next: ChatBubbleProps,
) {
  return (
    previous.message === next.message &&
    previous.isMine === next.isMine &&
    previous.canRevoke === next.canRevoke &&
    previous.canPin === next.canPin &&
    previous.revoking === next.revoking &&
    previous.pinning === next.pinning
  );
}

function MessageActionMenu({
  align,
  disabled,
  canRevoke,
  canPin,
  isPinned,
  onRevoke,
  onPin,
  onUnpin,
}: {
  align: "left" | "right";
  disabled?: boolean;
  canRevoke: boolean;
  canPin: boolean;
  isPinned: boolean;
  onRevoke?: () => void;
  onPin?: () => void;
  onUnpin?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
    origin: "top right",
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  function updateMenuPosition() {
    const button = buttonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const menuWidth = 192;
    const menuHeight = 44 + (canRevoke && canPin ? 40 : 0);
    const gap = 6;
    const edge = 8;
    const openUp = window.innerHeight - rect.bottom < menuHeight + gap + edge;
    const preferredLeft =
      align === "right" ? rect.right - menuWidth : rect.left;
    const left = Math.min(
      Math.max(preferredLeft, edge),
      window.innerWidth - menuWidth - edge,
    );
    const top = openUp
      ? Math.max(rect.top - menuHeight - gap, edge)
      : Math.min(rect.bottom + gap, window.innerHeight - menuHeight - edge);

    setMenuPosition({
      top,
      left,
      origin: openUp
        ? align === "right"
          ? "bottom right"
          : "bottom left"
        : align === "right"
          ? "top right"
          : "top left",
    });
  }

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      const clickedTrigger = rootRef.current?.contains(target);
      const clickedMenu = menuRef.current?.contains(target);
      if (!clickedTrigger && !clickedMenu) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [open, align]);

  function handleAction(action?: () => void) {
    setOpen(false);
    action?.();
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        "absolute bottom-0 z-20",
        align === "right" ? "-left-8" : "-right-8",
      )}
    >
      <MessageActionButton
        buttonRef={buttonRef}
        open={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      />

      {mounted
        ? createPortal(
            <div
              ref={menuRef}
              className={cn(
                "fixed z-[80] w-48 border-2 border-black bg-white p-1 shadow-[4px_4px_0_#000] transition duration-150 ease-out",
                open
                  ? "pointer-events-auto scale-100 opacity-100"
                  : "pointer-events-none scale-95 opacity-0",
              )}
              style={{
                top: menuPosition.top,
                left: menuPosition.left,
                transformOrigin: menuPosition.origin,
              }}
            >
              {canPin ? (
                <button
                  type="button"
                  className="flex h-9 w-full cursor-pointer items-center gap-2 px-3 text-left text-xs font-black uppercase text-black transition duration-150 hover:bg-acid active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={disabled}
                  onClick={() => handleAction(isPinned ? onUnpin : onPin)}
                >
                  {isPinned ? (
                    <PinOff aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : (
                    <Pin aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  {isPinned ? "Bỏ ghim tin nhắn" : "Ghim tin nhắn"}
                </button>
              ) : null}
              {canRevoke ? (
                <button
                  type="button"
                  className="flex h-9 w-full cursor-pointer items-center gap-2 px-3 text-left text-xs font-black uppercase text-black transition duration-150 hover:bg-acid active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={disabled}
                  onClick={() => handleAction(onRevoke)}
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Thu hồi tin nhắn
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function MessageActionButton({
  buttonRef,
  open,
  disabled,
  onClick,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={cn(
        "grid h-6 w-6 cursor-pointer place-items-center border-2 border-black bg-white/95 text-black shadow-[2px_2px_0_#000] transition duration-150 hover:bg-acid hover:shadow-[3px_3px_0_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-black/30",
        "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
        open ? "opacity-100" : "",
      )}
      aria-label="Mở menu tin nhắn"
      aria-expanded={open}
      disabled={disabled}
      onClick={onClick}
    >
      <MoreHorizontal aria-hidden="true" className="h-2.5 w-2.5" />
    </button>
  );
}
