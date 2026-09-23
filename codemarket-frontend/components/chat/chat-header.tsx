"use client";

import Link from "next/link";
import { ArrowLeft, Flag, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatAvatar } from "./chat-avatar";
import type { ChatConversation } from "@/types/chat";
import { formatChatTime, formatChatTimeTitle } from "@/utils/date";

function formatLastSeen(value?: string | null) {
  if (!value) return "Chưa rõ thời gian hoạt động";
  return `Hoạt động lần cuối ${formatChatTime(value)}`;
}

export function ChatHeader({
  conversation,
  backHref,
  isFullscreen,
  onFullscreenToggle,
  onReport,
  reconnecting,
  isOnline,
  typingLabel,
}: {
  conversation: ChatConversation;
  backHref: string;
  isFullscreen: boolean;
  onFullscreenToggle: () => void;
  onReport: () => void;
  reconnecting?: boolean;
  isOnline?: boolean;
  typingLabel?: string;
}) {
  const participant = conversation.otherParticipant;
  const name =
    participant.name ??
    participant.fullName ??
    participant.username ??
    participant.email ??
    "Người dùng";
  const statusText =
    typingLabel ||
    (reconnecting
      ? "Đang kết nối lại..."
      : isOnline
        ? "● Đang hoạt động"
        : formatLastSeen(participant.lastSeenAt));

  return (
    <div className="shrink-0 border-b-2 border-black bg-white p-3 sm:p-4">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={backHref}
            className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-paper shadow-brutal-sm lg:hidden"
            aria-label="Quay lại danh sách"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
          <div className="sm:block hidden">
            <ChatAvatar
              name={name}
              avatarUrl={participant.avatarUrl}
              className="h-11 w-11"
            />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-black uppercase text-black sm:text-lg">
              {name}
            </h1>
            <p
              className="truncate text-xs font-bold text-muted sm:text-sm"
              title={
                participant.lastSeenAt
                  ? formatChatTimeTitle(participant.lastSeenAt)
                  : undefined
              }
            >
              {statusText}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-12 w-12 shrink-0 p-0"
            onClick={onFullscreenToggle}
            aria-label={
              isFullscreen
                ? "Thoát chế độ toàn màn hình"
                : "Mở cửa sổ nhắn tin toàn màn hình"
            }
            aria-pressed={isFullscreen}
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            ) : (
              <Maximize2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-10 px-3"
            onClick={onReport}
          >
            <Flag aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">Báo cáo</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
