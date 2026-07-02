"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { useChatSocket } from "@/components/providers/chat-socket-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chatApi } from "@/lib/chat";
import { CHAT_UNREAD_CHANGED_EVENT } from "@/lib/chat-state";
import { ChatConversationItem } from "./chat-conversation-item";
import { EmptyConversation } from "./empty-conversation";
import type { ChatConversation } from "@/types/chat";

const REVOKED_MESSAGE_LABEL = "Tin nhắn đã được thu hồi";

export function ConversationList({
  basePath = "/messages",
}: {
  basePath?: "/messages" | "/seller/messages";
}) {
  const [items, setItems] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const { socket, reconnecting } = useChatSocket();

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const result = await chatApi.listConversations(appliedKeyword);
      setItems(result);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải cuộc trò chuyện.",
      );
    } finally {
      setLoading(false);
    }
  }, [appliedKeyword]);

  useEffect(() => {
    void load(true);
    const sync = () => void load(false);
    const onNewMessage = (payload: { conversation?: ChatConversation }) => {
      const nextConversation = payload.conversation;
      if (!nextConversation) {
        void load(false);
        return;
      }
      setItems((current) => {
        const map = new Map(current.map((item) => [item.id, item]));
        map.set(nextConversation.id, nextConversation);
        return Array.from(map.values()).sort((a, b) => {
          const aTime = a.lastMessageAt
            ? new Date(a.lastMessageAt).getTime()
            : 0;
          const bTime = b.lastMessageAt
            ? new Date(b.lastMessageAt).getTime()
            : 0;
          return bTime - aTime;
        });
      });
    };
    const onMessageRevoked = (payload: {
      conversationId?: string;
      isLatestMessage?: boolean;
    }) => {
      if (!payload.conversationId || !payload.isLatestMessage) return;
      setItems((current) =>
        current.map((item) =>
          item.id === payload.conversationId
            ? { ...item, lastMessage: REVOKED_MESSAGE_LABEL }
            : item,
        ),
      );
    };
    window.addEventListener(CHAT_UNREAD_CHANGED_EVENT, sync);
    socket?.on("newMessage", onNewMessage);
    socket?.on("message:new", onNewMessage);
    socket?.on("message:revoked", onMessageRevoked);
    socket?.on("messagesRead", sync);
    socket?.on("unreadUpdated", sync);
    return () => {
      window.removeEventListener(CHAT_UNREAD_CHANGED_EVENT, sync);
      socket?.off("newMessage", onNewMessage);
      socket?.off("message:new", onNewMessage);
      socket?.off("message:revoked", onMessageRevoked);
      socket?.off("messagesRead", sync);
      socket?.off("unreadUpdated", sync);
    };
  }, [load, socket]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedKeyword(keyword.trim());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-5 bg-acid p-5 sm:p-6">
        <h1 className="neo-page-title">Cuộc trò chuyện</h1>
        <p className="mt-2 text-sm font-bold uppercase text-black sm:text-base">
          Trao đổi giữa người mua và người bán trên CodeMarket.
        </p>
        {reconnecting ? (
          <p className="mt-3 inline-flex border-2 border-black bg-white px-3 py-1 text-xs font-black uppercase shadow-brutal-sm">
            ?ang k?t n?i l?i...
          </p>
        ) : null}
      </div>

      <div className="neo-card mb-4 bg-white p-3">
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="Tìm theo người dùng, sản phẩm hoặc tin nhắn gần nhất"
          aria-label="Tìm cuộc trò chuyện"
        />
      </div>

      {loading ? (
        <AdminLoadingState label="ĐANG TẢI CUỘC TRÒ CHUYỆN..." />
      ) : error ? (
        <div className="neo-card bg-white p-6">
          <p className="font-black uppercase text-black">
            Không thể tải cuộc trò chuyện.
          </p>
          <p className="mt-2 break-words text-sm font-semibold text-muted">
            {error}
          </p>
          <Button
            type="button"
            variant="yellow"
            className="mt-4"
            onClick={() => load(true)}
          >
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyConversation />
      ) : (
        <div className="grid gap-4">
          {items.map((conversation) => (
            <ChatConversationItem
              key={conversation.id}
              conversation={conversation}
              href={`${basePath}/${conversation.id}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
