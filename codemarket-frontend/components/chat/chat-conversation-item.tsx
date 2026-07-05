import Link from "next/link";
import { memo } from "react";
import { Clock } from "lucide-react";
import { ChatAvatar } from "./chat-avatar";
import { UnreadBadge } from "./unread-badge";
import type { ChatConversation } from "@/types/chat";
import { formatChatTime, formatChatTimeTitle } from "@/utils/date";

export const ChatConversationItem = memo(function ChatConversationItem({
  conversation,
  href,
}: {
  conversation: ChatConversation;
  href: string;
}) {
  const participant = conversation.otherParticipant;
  const name =
    participant.name ??
    participant.fullName ??
    participant.username ??
    participant.email ??
    "Người dùng";
  const timeLabel = conversation.lastMessageAt
    ? formatChatTime(conversation.lastMessageAt)
    : "Chưa có tin nhắn";

  return (
    <Link
      href={href}
      className="neo-card-hover flex min-w-0 items-start gap-3 bg-white p-4"
    >
      <ChatAvatar name={name} avatarUrl={participant.avatarUrl} />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-black uppercase text-black sm:text-lg">
              {name}
            </h2>

            <p className="mt-1 line-clamp-1 text-sm font-bold text-muted">
              {conversation.product.title}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <UnreadBadge count={conversation.unreadCount} />

            <div
              className="flex items-center gap-1 text-[11px] font-black uppercase text-muted sm:text-xs"
              title={formatChatTimeTitle(conversation.lastMessageAt)}
            >
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              {timeLabel}
            </div>
          </div>
        </div>

        <p className="mt-2 line-clamp-2 break-words text-sm font-semibold leading-6 text-black">
          {conversation.lastMessage || "Hãy bắt đầu cuộc trò chuyện."}
        </p>
      </div>
    </Link>
  );
});
