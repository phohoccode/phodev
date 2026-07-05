"use client";

import Link from "next/link";
import { ArrowLeft, Flag } from "lucide-react";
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
  onReport,
  reconnecting,
  isOnline,
  typingLabel,
}: {
  conversation: ChatConversation;
  backHref: string;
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
    <div className="border-b-2 border-black bg-white p-3 sm:p-4">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={backHref}
            className="grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-paper shadow-brutal-sm lg:hidden"
            aria-label="Quay lại danh sách"
          >
            <ArrowLeft className="h-5 w-5" />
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
        <Button
          type="button"
          variant="secondary"
          className="h-10 px-3"
          onClick={onReport}
        >
          <Flag className="h-4 w-4" />
          <span className="hidden sm:inline">Báo cáo</span>
        </Button>
      </div>
    </div>
  );
}
