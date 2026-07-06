"use client";

import { useCallback, useRef, useState } from "react";

export function useChatScroll() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const [hasNewMessage, setHasNewMessage] = useState(false);

  const isNearBottom = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return true;
    return node.scrollHeight - node.scrollTop - node.clientHeight < 120;
  }, []);

  const scrollToBottom = useCallback(() => {
    window.requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (node) {
        node.scrollTop = node.scrollHeight;
        setHasNewMessage(false);
      }
    });
  }, []);

  return {
    scrollRef,
    topSentinelRef,
    hasNewMessage,
    setHasNewMessage,
    isNearBottom,
    scrollToBottom,
  };
}
