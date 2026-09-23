"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { useChatSocket } from "@/components/providers/chat-socket-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chatApi } from "@/lib/chat";
import { getUserFacingErrorMessage } from "@/lib/api";
import { ChatConversationItem } from "./chat-conversation-item";
import { EmptyConversation } from "./empty-conversation";
import type { ChatConversation } from "@/types/chat";

const REVOKED_MESSAGE_LABEL = "Tin nhắn đã được thu hồi";

function conversationTime(conversation: ChatConversation) {
  return new Date(
    conversation.lastMessageAt ??
      conversation.updatedAt ??
      conversation.createdAt,
  ).getTime();
}

function sortConversations(conversations: ChatConversation[]) {
  return [...conversations].sort(
    (a, b) => conversationTime(b) - conversationTime(a),
  );
}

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
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const { socket, reconnecting } = useChatSocket();
  const loadingRef = useRef(false);

  const mergeConversations = useCallback(
    (current: ChatConversation[], next: ChatConversation[]) => {
      const existing = new Set(current.map((item) => item.id));
      return sortConversations([
        ...current.map(
          (item) => next.find((nextItem) => nextItem.id === item.id) ?? item,
        ),
        ...next.filter((item) => !existing.has(item.id)),
      ]);
    },
    [],
  );

  const load = useCallback(
    async ({
      reset = false,
      cursor = null,
      showLoading = false,
    }: {
      reset?: boolean;
      cursor?: string | null;
      showLoading?: boolean;
    } = {}) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      if (showLoading) setLoading(true);
      if (!reset) setLoadingMore(true);
      try {
        const result = await chatApi.listConversationsPage({
          q: appliedKeyword,
          limit: 30,
          cursor,
        });
        setItems((current) =>
          reset ? result.items : mergeConversations(current, result.items),
        );
        setNextCursor(result.nextCursor ?? null);
        setHasMore(Boolean(result.hasMore ?? result.hasNext));
        setError("");
      } catch (err) {
        setError(
          getUserFacingErrorMessage(err, "Không thể tải cuộc trò chuyện."),
        );
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [appliedKeyword, mergeConversations],
  );

  useEffect(() => {
    void load({ reset: true, showLoading: true });
  }, [load]);

  useEffect(() => {
    const onConversationUpdated = (payload: {
      conversation?: ChatConversation;
    }) => {
      if (!payload.conversation) return;
      setItems((current) => {
        const exists = current.some(
          (item) => item.id === payload.conversation!.id,
        );
        if (!exists && appliedKeyword) return current;

        return sortConversations(
          exists
            ? current.map((item) =>
                item.id === payload.conversation!.id
                  ? payload.conversation!
                  : item,
              )
            : [payload.conversation!, ...current],
        );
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
    socket?.on("conversation:updated", onConversationUpdated);
    socket?.on("message:revoked", onMessageRevoked);
    return () => {
      socket?.off("conversation:updated", onConversationUpdated);
      socket?.off("message:revoked", onMessageRevoked);
    };
  }, [appliedKeyword, socket]);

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
            Đang kết nối lại...
          </p>
        ) : null}
      </div>

      <div className="mb-6">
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
            onClick={() => load({ reset: true, showLoading: true })}
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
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
          {hasMore ? (
            <Button
              type="button"
              variant="ghost"
              disabled={loadingMore || !nextCursor}
              onClick={() => load({ cursor: nextCursor })}
            >
              {loadingMore ? (
                <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
              )}
              {loadingMore ? "Đang tải..." : "Tải thêm cuộc trò chuyện"}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
