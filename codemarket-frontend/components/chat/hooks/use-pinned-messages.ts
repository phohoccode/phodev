"use client";

import { useCallback, useRef, useState } from "react";
import { chatApi } from "@/lib/chat";
import type { ChatMessage } from "@/types/chat";

export function usePinnedMessages(conversationId: string) {
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);
  const pinnedMessagesRequestRef = useRef<string | null>(null);

  const loadPinnedMessages = useCallback(async () => {
    if (pinnedMessagesRequestRef.current === conversationId) return;

    pinnedMessagesRequestRef.current = conversationId;
    try {
      const pinned = await chatApi.getPinnedMessages(conversationId);
      if (pinnedMessagesRequestRef.current === conversationId) {
        setPinnedMessages(pinned);
      }
    } catch {
      // Pinned messages are secondary data. Keep the chat usable if this fails.
    } finally {
      if (pinnedMessagesRequestRef.current === conversationId) {
        pinnedMessagesRequestRef.current = null;
      }
    }
  }, [conversationId]);

  return {
    pinnedMessages,
    setPinnedMessages,
    loadPinnedMessages,
  };
}
