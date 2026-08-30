"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { useAuth } from "@/components/auth/auth-provider";
import { useChatSocket } from "@/components/providers/chat-socket-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { chatApi } from "@/lib/chat";
import { emitChatUnreadChanged } from "@/lib/chat-state";
import { getUserFacingApiMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ChatBubble } from "./chat-bubble";
import { ChatHeader } from "./chat-header";
import { ChatInput } from "./chat-input";
import { ChatSafetyWarning } from "./chat-safety-warning";
import { EmptyConversation } from "./empty-conversation";
import { useChatScroll } from "./hooks/use-chat-scroll";
import { usePinnedMessages } from "./hooks/use-pinned-messages";
import { useTyping } from "./hooks/use-typing";
import type {
  ChatConversation,
  ChatConversationDetail,
  ChatMessage,
  QuickReply,
} from "@/types/chat";

const RECALL_WINDOW_MS = 10 * 60 * 1000;
const MESSAGE_PAGE_LIMIT = 30;
const REVOKED_MESSAGE_LABEL = "Tin nhắn đã được thu hồi";

function compareMessagesByTime(left: ChatMessage, right: ChatMessage) {
  const timeDiff =
    new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
  if (timeDiff !== 0) return timeDiff;
  return left.id.localeCompare(right.id);
}

function mergeMessagesInTimeline(
  current: ChatMessage[],
  nextMessages: ChatMessage[],
) {
  const messageMap = new Map(current.map((message) => [message.id, message]));
  nextMessages.forEach((message) => {
    messageMap.set(message.id, message);
  });
  return Array.from(messageMap.values()).sort(compareMessagesByTime);
}

export function ChatRoom({
  conversationId,
  backHref = "/messages",
}: {
  conversationId: string;
  backHref?: "/messages" | "/seller/messages";
}) {
  const { socket, connected, reconnecting } = useChatSocket();
  const { user } = useAuth();
  const [conversation, setConversation] = useState<ChatConversation | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [hasLoadedAllMessages, setHasLoadedAllMessages] = useState(false);
  const [hasLoadedOlderMessages, setHasLoadedOlderMessages] = useState(false);
  const [nextMessageCursor, setNextMessageCursor] = useState<string | null>(
    null,
  );
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [reportOpen, setReportOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reporting, setReporting] = useState(false);
  const [isOtherOnline, setIsOtherOnline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [inputShake, setInputShake] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);
  const [failedPayload, setFailedPayload] = useState<{
    text: string;
    images: File[];
  } | null>(null);
  const messageRefs = useRef(new Map<string, HTMLDivElement | null>());
  const loadedMessageCursorsRef = useRef(new Set<string>());
  const requestedMessageCursorsRef = useRef(new Set<string>());
  const nextMessageCursorRef = useRef<string | null>(null);
  const loadingRef = useRef(false);
  const loadingOlderMessagesRef = useRef(false);
  const hasLoadedAllMessagesRef = useRef(false);
  const pendingSocketPayloadRef = useRef<{
    text: string;
    images: File[];
  } | null>(null);

  const currentUserId = user?.id;
  const otherUserId =
    conversation?.otherParticipant.userId ?? conversation?.otherParticipant.id;
  const {
    scrollRef,
    topSentinelRef,
    hasNewMessage,
    setHasNewMessage,
    isNearBottom,
    scrollToBottom,
  } = useChatScroll();
  const changeFullscreen = useCallback(
    (nextFullscreen: boolean) => {
      const timeline = scrollRef.current;
      const previousScrollTop = timeline?.scrollTop;
      setIsFullscreen(nextFullscreen);
      if (timeline && previousScrollTop !== undefined) {
        window.requestAnimationFrame(() => {
          timeline.scrollTop = previousScrollTop;
        });
      }
    },
    [scrollRef],
  );
  const { pinnedMessages, setPinnedMessages, loadPinnedMessages } =
    usePinnedMessages(conversationId);
  const { typingLabel, emitTyping, handleTypingEvent } = useTyping({
    socket,
    connected,
    conversationId,
    currentUserId,
  });

  const mergeMessages = useCallback(
    (
      nextMessages: ChatMessage[],
      placement: "append" | "prepend" | "replace" | "timeline" = "append",
    ) => {
      setMessages((current) => {
        if (placement === "replace") return nextMessages;
        if (placement === "timeline") {
          return mergeMessagesInTimeline(current, nextMessages);
        }

        const currentIds = new Set(current.map((message) => message.id));
        const incoming = new Map(
          nextMessages.map((message) => [message.id, message]),
        );
        const updatedCurrent = current.map(
          (message) => incoming.get(message.id) ?? message,
        );
        const additions = nextMessages.filter(
          (message) => !currentIds.has(message.id),
        );

        return placement === "prepend"
          ? [...additions, ...updatedCurrent]
          : [...updatedCurrent, ...additions];
      });
    },
    [],
  );

  const markMessageRevoked = useCallback(
    (payload: {
      conversationId?: string;
      messageId?: string;
      revokedAt?: string | null;
      revokedBy?: string | null;
      isLatestMessage?: boolean;
    }) => {
      if (payload.conversationId !== conversationId || !payload.messageId) {
        return;
      }
      setMessages((current) => {
        const next = current.map((message) =>
          message.id === payload.messageId
            ? {
                ...message,
                content: null,
                text: null,
                image: null,
                imageUrl: null,
                images: [],
                isRevoked: true,
                revokedAt: payload.revokedAt ?? new Date().toISOString(),
                revokedBy: payload.revokedBy ?? null,
              }
            : message,
        );
        const last = next[next.length - 1];
        if (payload.isLatestMessage ?? last?.id === payload.messageId) {
          setConversation((currentConversation) =>
            currentConversation
              ? {
                  ...currentConversation,
                  lastMessage: REVOKED_MESSAGE_LABEL,
                }
              : currentConversation,
          );
        }
        return next;
      });
      setPinnedMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? {
                ...message,
                content: null,
                text: null,
                image: null,
                imageUrl: null,
                images: [],
                isRevoked: true,
                revokedAt: payload.revokedAt ?? new Date().toISOString(),
                revokedBy: payload.revokedBy ?? null,
              }
            : message,
        ),
      );
    },
    [conversationId],
  );

  const markMessagesRead = useCallback(
    (payload: {
      conversationId?: string;
      readerId?: string;
      readAt?: string | null;
    }) => {
      if (payload.conversationId !== conversationId || !payload.readerId)
        return;
      const readAt = payload.readAt ?? new Date().toISOString();
      setMessages((current) =>
        current.map((message) =>
          message.senderId !== payload.readerId
            ? { ...message, isRead: true, readAt }
            : message,
        ),
      );
    },
    [conversationId],
  );

  const markMessagePinned = useCallback(
    (payload: {
      conversationId?: string;
      messageId?: string;
      pinnedAt?: string | null;
      pinnedBy?: string | null;
    }) => {
      if (payload.conversationId !== conversationId || !payload.messageId)
        return;
      const pinnedAt = payload.pinnedAt ?? new Date().toISOString();
      const pinnedBy = payload.pinnedBy ?? null;
      let nextPinnedMessage: ChatMessage | null = null;

      setMessages((current) =>
        current.map((message) => {
          if (message.id !== payload.messageId) return message;
          nextPinnedMessage = {
            ...message,
            isPinned: true,
            pinnedAt,
            pinnedBy,
          };
          return nextPinnedMessage;
        }),
      );

      if (nextPinnedMessage) {
        setPinnedMessages((current) => {
          const map = new Map(current.map((message) => [message.id, message]));
          map.set(nextPinnedMessage!.id, nextPinnedMessage!);
          return Array.from(map.values()).sort(
            (a, b) =>
              new Date(b.pinnedAt ?? b.createdAt).getTime() -
              new Date(a.pinnedAt ?? a.createdAt).getTime(),
          );
        });
      }
    },
    [conversationId],
  );

  const markMessageUnpinned = useCallback(
    (payload: { conversationId?: string; messageId?: string }) => {
      if (payload.conversationId !== conversationId || !payload.messageId)
        return;
      setMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? {
                ...message,
                isPinned: false,
                pinnedAt: null,
                pinnedBy: null,
              }
            : message,
        ),
      );
      setPinnedMessages((current) =>
        current.filter((message) => message.id !== payload.messageId),
      );
    },
    [conversationId],
  );

  const mergeDetail = useCallback(
    (detail: ChatConversationDetail) => {
      setConversation(detail.conversation);
      mergeMessages(detail.messages, "replace");
    },
    [mergeMessages],
  );

  const updateNextMessageCursor = useCallback((cursor: string | null) => {
    nextMessageCursorRef.current = cursor;
    setNextMessageCursor(cursor);
  }, []);

  const updateHasLoadedAllMessages = useCallback((value: boolean) => {
    hasLoadedAllMessagesRef.current = value;
    setHasLoadedAllMessages(value);
  }, []);

  const loadInitialConversation = useCallback(async () => {
    loadingRef.current = true;
    setLoading(true);
    setMessages([]);
    setPinnedMessages([]);
    setHasLoadedOlderMessages(false);
    loadingOlderMessagesRef.current = false;
    setLoadingOlderMessages(false);
    updateHasLoadedAllMessages(false);
    updateNextMessageCursor(null);
    loadedMessageCursorsRef.current.clear();
    requestedMessageCursorsRef.current.clear();
    try {
      const detail = await chatApi.getConversation(
        conversationId,
        1,
        MESSAGE_PAGE_LIMIT,
      );
      loadedMessageCursorsRef.current.add("__initial__");
      mergeDetail(detail);
      const hasMore = detail.hasMore ?? detail.hasNext;
      updateNextMessageCursor(hasMore ? (detail.nextCursor ?? null) : null);
      updateHasLoadedAllMessages(!hasMore);
      setError("");
      scrollToBottom();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải cuộc trò chuyện.",
      );
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [
    conversationId,
    mergeDetail,
    scrollToBottom,
    updateHasLoadedAllMessages,
    updateNextMessageCursor,
  ]);

  const loadOlderMessages = useCallback(async () => {
    const cursor = nextMessageCursorRef.current;
    if (
      !cursor ||
      loadingRef.current ||
      loadingOlderMessagesRef.current ||
      hasLoadedAllMessagesRef.current ||
      loadedMessageCursorsRef.current.has(cursor) ||
      requestedMessageCursorsRef.current.has(cursor)
    ) {
      return;
    }

    const node = scrollRef.current;
    const previousScrollHeight = node?.scrollHeight ?? 0;
    const previousScrollTop = node?.scrollTop ?? 0;

    requestedMessageCursorsRef.current.add(cursor);
    loadingOlderMessagesRef.current = true;
    setLoadingOlderMessages(true);

    try {
      const detail = await chatApi.getConversation(
        conversationId,
        1,
        MESSAGE_PAGE_LIMIT,
        cursor,
      );
      loadedMessageCursorsRef.current.add(cursor);
      setConversation(detail.conversation);
      mergeMessages(detail.messages, "prepend");
      setHasLoadedOlderMessages(true);
      const hasMore = detail.hasMore ?? detail.hasNext;
      updateNextMessageCursor(hasMore ? (detail.nextCursor ?? null) : null);
      updateHasLoadedAllMessages(!hasMore);
      window.requestAnimationFrame(() => {
        const nextNode = scrollRef.current;
        if (!nextNode) return;
        nextNode.scrollTop =
          nextNode.scrollHeight - previousScrollHeight + previousScrollTop;
      });
    } catch (err) {
      setToastType("error");
      setToast(
        err instanceof Error ? err.message : "Không thể tải tin nhắn cũ.",
      );
      window.setTimeout(() => setToast(""), 2600);
    } finally {
      requestedMessageCursorsRef.current.delete(cursor);
      loadingOlderMessagesRef.current = false;
      setLoadingOlderMessages(false);
    }
  }, [
    conversationId,
    updateHasLoadedAllMessages,
    updateNextMessageCursor,
    mergeMessages,
  ]);

  const markRead = useCallback(async () => {
    try {
      if (socket && connected) {
        socket.emit("markRead", { conversationId });
      } else {
        await chatApi.markAsRead(conversationId);
        emitChatUnreadChanged();
      }
    } catch {
      // Read state is best-effort on the client.
    }
  }, [connected, conversationId, socket]);

  useEffect(() => {
    void loadInitialConversation();
  }, [loadInitialConversation]);

  useEffect(() => {
    void loadPinnedMessages();
  }, [loadPinnedMessages]);

  useEffect(() => {
    const root = scrollRef.current;
    const target = topSentinelRef.current;
    if (
      !root ||
      !target ||
      loading ||
      loadingOlderMessages ||
      hasLoadedAllMessages ||
      !nextMessageCursor
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void loadOlderMessages();
        }
      },
      {
        root,
        rootMargin: "160px 0px 0px 0px",
        threshold: 0,
      },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasLoadedAllMessages, loadOlderMessages, loading, nextMessageCursor]);

  useEffect(() => {
    if (!user?.hasSellerProfile) {
      setQuickReplies([]);
      return;
    }

    let ignore = false;
    chatApi
      .listQuickReplies()
      .then((items) => {
        if (!ignore) setQuickReplies(items);
      })
      .catch(() => {
        if (!ignore) setQuickReplies([]);
      });

    return () => {
      ignore = true;
    };
  }, [user?.hasSellerProfile]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") changeFullscreen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [changeFullscreen, isFullscreen]);

  useEffect(() => {
    if (!socket || !connected) return;

    socket.emit("joinConversation", { conversationId });
    void markRead();

    return () => {
      socket.emit("leaveConversation", { conversationId });
    };
  }, [connected, conversationId, markRead, socket]);

  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (payload: { message?: ChatMessage }) => {
      if (!payload.message) return;
      if (payload.message.conversationId !== conversationId) return;

      const shouldStick = isNearBottom();
      const isMine = currentUserId === payload.message.senderId;
      mergeMessages([payload.message], "append");
      if (shouldStick) {
        scrollToBottom();
      } else {
        setHasNewMessage(true);
      }
      if (!isMine) void markRead();
      if (isMine) {
        pendingSocketPayloadRef.current = null;
        setFailedPayload(null);
      }
    };

    const onJoinedConversation = (next: ChatConversation) => {
      if (next.id === conversationId) setConversation(next);
    };

    const onOnline = (payload: { userId?: string }) => {
      if (payload.userId && payload.userId === otherUserId) {
        setIsOtherOnline(true);
      }
    };

    const onOffline = (payload: { userId?: string }) => {
      if (payload.userId && payload.userId === otherUserId) {
        setIsOtherOnline(false);
      }
    };

    const onSocketError = (payload: { message?: string }) => {
      if (pendingSocketPayloadRef.current) {
        setFailedPayload(pendingSocketPayloadRef.current);
        pendingSocketPayloadRef.current = null;
      }
      setToastType("error");
      setToast(
        getUserFacingApiMessage(
          500,
          { message: payload.message },
          "Kết nối chat gặp lỗi. Vui lòng thử lại.",
        ),
      );
      window.setTimeout(() => setToast(""), 2600);
    };

    socket.on("message:new", onNewMessage);
    socket.on("message:read", markMessagesRead);
    socket.on("message:pinned", markMessagePinned);
    socket.on("message:unpinned", markMessageUnpinned);
    socket.on("message:revoked", markMessageRevoked);
    socket.on("joinedConversation", onJoinedConversation);
    socket.on("userTyping", handleTypingEvent);
    socket.on("online", onOnline);
    socket.on("offline", onOffline);
    socket.on("socketError", onSocketError);
    return () => {
      socket.off("message:new", onNewMessage);
      socket.off("message:read", markMessagesRead);
      socket.off("message:pinned", markMessagePinned);
      socket.off("message:unpinned", markMessageUnpinned);
      socket.off("message:revoked", markMessageRevoked);
      socket.off("joinedConversation", onJoinedConversation);
      socket.off("userTyping", handleTypingEvent);
      socket.off("online", onOnline);
      socket.off("offline", onOffline);
      socket.off("socketError", onSocketError);
    };
  }, [
    conversationId,
    currentUserId,
    handleTypingEvent,
    isNearBottom,
    markRead,
    markMessagesRead,
    markMessagePinned,
    markMessageRevoked,
    markMessageUnpinned,
    otherUserId,
    scrollToBottom,
    socket,
    mergeMessages,
  ]);

  async function send(payload: { text: string; images: File[] }) {
    setSending(true);
    setFailedPayload(null);
    try {
      const created = await chatApi.sendMessage({
        conversationId,
        text: payload.text,
        images: payload.images,
        onUploadProgress:
          payload.images.length > 0 ? setUploadProgress : undefined,
      });
      mergeMessages([created], "append");
      setToastType("success");
      setToast("Đã gửi tin nhắn.");
      scrollToBottom();
    } catch (err) {
      setFailedPayload(payload);
      setToastType("error");
      setToast(err instanceof Error ? err.message : "Không gửi được tin nhắn.");
      setInputShake(true);
      window.setTimeout(() => setInputShake(false), 320);
      throw err;
    } finally {
      setSending(false);
      setUploadProgress(null);
      window.setTimeout(() => setToast(""), 2600);
    }
  }

  async function revokeMessage(messageId: string) {
    setRevokingId(messageId);
    try {
      const revoked = await chatApi.revokeMessage(messageId);
      markMessageRevoked({
        conversationId: revoked.conversationId,
        messageId: revoked.id,
        revokedAt: revoked.revokedAt,
        revokedBy: revoked.revokedBy,
        isLatestMessage: revoked.isLatestMessage,
      });
      setToastType("success");
      setToast("Đã thu hồi tin nhắn.");
    } catch (err) {
      setToastType("error");
      setToast(
        err instanceof Error ? err.message : "Không thể thu hồi tin nhắn.",
      );
    } finally {
      setRevokingId(null);
      window.setTimeout(() => setToast(""), 2600);
    }
  }

  async function pinMessage(messageId: string) {
    setPinningId(messageId);
    try {
      const pinned = await chatApi.pinMessage(messageId);
      markMessagePinned({
        conversationId: pinned.conversationId,
        messageId: pinned.id,
        pinnedAt: pinned.pinnedAt,
        pinnedBy: pinned.pinnedBy,
      });
      setPinnedMessages((current) => {
        const map = new Map(current.map((message) => [message.id, message]));
        map.set(pinned.id, pinned);
        return Array.from(map.values()).sort(
          (a, b) =>
            new Date(b.pinnedAt ?? b.createdAt).getTime() -
            new Date(a.pinnedAt ?? a.createdAt).getTime(),
        );
      });
      setToastType("success");
      setToast("Đã ghim tin nhắn.");
    } catch (err) {
      setToastType("error");
      setToast(err instanceof Error ? err.message : "Không thể ghim tin nhắn.");
    } finally {
      setPinningId(null);
      window.setTimeout(() => setToast(""), 2600);
    }
  }

  async function unpinMessage(messageId: string) {
    setPinningId(messageId);
    try {
      const unpinned = await chatApi.unpinMessage(messageId);
      markMessageUnpinned({
        conversationId: unpinned.conversationId,
        messageId: unpinned.id,
      });
      setPinnedMessages((current) =>
        current.filter((message) => message.id !== unpinned.id),
      );
      setToastType("success");
      setToast("Đã bỏ ghim tin nhắn.");
    } catch (err) {
      setToastType("error");
      setToast(
        err instanceof Error ? err.message : "Không thể bỏ ghim tin nhắn.",
      );
    } finally {
      setPinningId(null);
      window.setTimeout(() => setToast(""), 2600);
    }
  }

  function scrollToMessage(messageId: string) {
    const node = messageRefs.current.get(messageId);
    if (!node) {
      const pinned = pinnedMessages.find((message) => message.id === messageId);
      if (pinned) {
        mergeMessages([pinned], "timeline");
        window.setTimeout(() => scrollToMessage(messageId), 50);
      }
      return;
    }
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(messageId);
    window.setTimeout(() => setHighlightedMessageId(null), 1800);
  }

  function messagePreview(message: ChatMessage) {
    if (message.isRevoked) return "Tin nhắn đã được thu hồi.";
    if (message.content) return message.content;
    if (message.images?.length && message.images.length > 1) {
      return `${message.images.length} ảnh trong tin nhắn`;
    }
    if (message.imageUrl || message.images?.length) return "Ảnh trong tin nhắn";
    return "Tin nhắn";
  }

  function canRevokeMessage(message: ChatMessage) {
    return (
      currentUserId === message.senderId &&
      !message.isRevoked &&
      now - new Date(message.createdAt).getTime() <= RECALL_WINDOW_MS
    );
  }

  function canPinMessage(message: ChatMessage) {
    return Boolean(currentUserId) && !message.isRevoked;
  }

  async function report() {
    if (!reportReason.trim()) {
      setToastType("error");
      setToast("Vui lòng nhập lý do báo cáo.");
      return;
    }

    setReporting(true);
    try {
      await chatApi.reportConversation(conversationId, reportReason.trim());
      setReportOpen(false);
      setReportReason("");
      setToastType("success");
      setToast("Đã gửi báo cáo cuộc trò chuyện.");
    } catch (err) {
      setToastType("error");
      setToast(err instanceof Error ? err.message : "Không thể gửi báo cáo.");
    } finally {
      setReporting(false);
      window.setTimeout(() => setToast(""), 2600);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <AdminLoadingState label="ĐANG TẢI TIN NHẮN..." />
      </div>
    );
  }

  if (error && !conversation) {
    return (
      <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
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
            onClick={() => loadInitialConversation()}
          >
            Thử lại
          </Button>
        </div>
      </div>
    );
  }

  if (!conversation) return null;

  return (
    <div
      className={cn(
        isFullscreen
          ? "fixed inset-0 z-[60] flex h-dvh w-screen min-h-0 max-w-none overflow-hidden bg-paper p-0"
          : "mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8",
      )}
    >
      <div
        className={cn(
          "neo-card flex min-h-0 flex-col overflow-hidden bg-paper",
          isFullscreen
            ? "h-full w-full shadow-none"
            : "h-[calc(100vh-9rem)] min-h-[32rem]",
        )}
      >
        <ChatHeader
          conversation={conversation}
          backHref={backHref}
          isFullscreen={isFullscreen}
          onFullscreenToggle={() => changeFullscreen(!isFullscreen)}
          onReport={() => setReportOpen(true)}
          reconnecting={reconnecting}
          isOnline={isOtherOnline}
          typingLabel={typingLabel}
        />
        {pinnedMessages.length > 0 ? (
          <details className="shrink-0 border-b-2 border-black bg-white px-3 py-2 sm:px-5">
            <summary className="cursor-pointer text-sm font-black uppercase text-black">
              📌 Tin nhắn ghim ({pinnedMessages.length})
            </summary>
            <div className="mt-2 grid max-h-[min(16rem,35dvh)] gap-2 overflow-y-auto pb-1">
              {pinnedMessages.map((message) => (
                <button
                  key={message.id}
                  type="button"
                  className="border-2 border-black bg-paper px-3 py-2 text-left text-xs font-bold shadow-brutal-sm transition hover:bg-acid"
                  onClick={() => scrollToMessage(message.id)}
                >
                  <span className="block truncate font-black uppercase">
                    {message.senderId === currentUserId ? "Bạn" : "Đối phương"}
                  </span>
                  <span className="line-clamp-2 break-words">
                    {messagePreview(message)}
                  </span>
                </button>
              ))}
            </div>
          </details>
        ) : null}
        <div
          ref={scrollRef}
          className="relative min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface p-3 sm:p-5"
        >
          <div ref={topSentinelRef} className="h-1" />
          {loadingOlderMessages ? (
            <div className="mx-auto w-fit border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase shadow-brutal-sm">
              Đang tải tin nhắn cũ...
            </div>
          ) : null}
          {hasLoadedOlderMessages && hasLoadedAllMessages ? (
            <div className="mx-auto w-fit border-2 border-black bg-paper px-3 py-2 text-xs font-black uppercase text-muted shadow-brutal-sm">
              Đã hiển thị toàn bộ lịch sử
            </div>
          ) : null}
          {messages.length === 0 ? (
            <EmptyConversation
              title="Hãy bắt đầu cuộc trò chuyện."
              description="Gửi câu hỏi về sản phẩm, demo hoặc hỗ trợ trước khi mua."
            />
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                ref={(node) => {
                  if (node) {
                    messageRefs.current.set(message.id, node);
                  } else {
                    messageRefs.current.delete(message.id);
                  }
                }}
                className={
                  highlightedMessageId === message.id
                    ? "outline outline-4 outline-acid"
                    : ""
                }
              >
                <ChatBubble
                  message={message}
                  isMine={message.senderId === currentUserId}
                  canRevoke={canRevokeMessage(message)}
                  canPin={canPinMessage(message)}
                  revoking={revokingId === message.id}
                  pinning={pinningId === message.id}
                  onRevoke={() => setRevokeTarget(message.id)}
                  onPin={() => void pinMessage(message.id)}
                  onUnpin={() => void unpinMessage(message.id)}
                />
              </div>
            ))
          )}
          {hasNewMessage ? (
            <button
              type="button"
              className="sticky bottom-2 left-1/2 z-10 -translate-x-1/2 border-2 border-black bg-acid px-3 py-2 text-xs font-black uppercase shadow-brutal-sm"
              onClick={scrollToBottom}
            >
              Tin nhắn mới ↓
            </button>
          ) : null}
        </div>
        {failedPayload ? (
          <div className="border-t-2 border-black bg-punch px-4 py-2 text-sm font-black text-black">
            Không gửi được tin nhắn.
            <button
              type="button"
              className="ml-2 underline decoration-2 underline-offset-4"
              onClick={() => send(failedPayload)}
            >
              Gửi lại
            </button>
          </div>
        ) : null}
        <ChatSafetyWarning conversationId={conversationId} />
        <ChatInput
          disabled={sending}
          onSend={send}
          onTyping={emitTyping}
          quickReplies={quickReplies}
          shake={inputShake}
          uploadProgress={uploadProgress}
          onError={(message) => {
            setToastType("error");
            setToast(message);
            window.setTimeout(() => setToast(""), 2600);
          }}
        />
      </div>

      <Dialog
        open={reportOpen}
        title="Báo cáo cuộc trò chuyện"
        onClose={() => setReportOpen(false)}
      >
        <label className="grid gap-2">
          <span className="text-sm font-black uppercase">Lý do</span>
          <textarea
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            rows={4}
            className="border-2 border-black bg-white p-3 text-sm font-semibold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            placeholder="Nhập lý do báo cáo..."
          />
        </label>
        <Button
          type="button"
          variant="pink"
          className="mt-4 w-full"
          disabled={reporting}
          onClick={report}
        >
          {reporting ? "Đang gửi..." : "Gửi báo cáo"}
        </Button>
      </Dialog>
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Thu hồi tin nhắn?"
        description="Tin nhắn này sẽ không còn hiển thị nội dung trong cuộc trò chuyện."
        confirmText="Thu hồi"
        variant="danger"
        loading={Boolean(revokingId)}
        onConfirm={async () => {
          if (!revokeTarget) return;
          await revokeMessage(revokeTarget);
          setRevokeTarget(null);
        }}
        onClose={() => {
          if (!revokingId) setRevokeTarget(null);
        }}
      />
      <Toast message={toast} type={toastType} />
    </div>
  );
}
