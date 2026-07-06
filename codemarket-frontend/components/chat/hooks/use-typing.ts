"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";

type TypingPayload = {
  conversationId?: string;
  userId?: string;
  isTyping?: boolean;
};

export function useTyping({
  socket,
  connected,
  conversationId,
  currentUserId,
}: {
  socket: Socket | null;
  connected: boolean;
  conversationId: string;
  currentUserId?: string;
}) {
  const [typingLabel, setTypingLabel] = useState("");
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingAtRef = useRef(0);

  const clearTypingTimeout = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  }, []);

  const handleTypingEvent = useCallback(
    (payload: TypingPayload) => {
      if (payload.conversationId !== conversationId) return;
      if (!payload.userId || payload.userId === currentUserId) return;
      clearTypingTimeout();
      setTypingLabel("Đối phương đang nhập...");
      typingTimeoutRef.current = setTimeout(() => setTypingLabel(""), 3000);
    },
    [clearTypingTimeout, conversationId, currentUserId],
  );

  const emitTyping = useCallback(() => {
    if (!socket || !connected) return;
    const now = Date.now();
    if (now - lastTypingAtRef.current < 1200) return;
    lastTypingAtRef.current = now;
    socket.emit("typing", { conversationId, isTyping: true });
  }, [connected, conversationId, socket]);

  useEffect(() => clearTypingTimeout, [clearTypingTimeout]);

  return {
    typingLabel,
    emitTyping,
    handleTypingEvent,
  };
}
