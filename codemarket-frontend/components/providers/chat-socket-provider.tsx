"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "@/components/auth/auth-provider";
import { emitChatUnreadChanged } from "@/lib/chat-state";
import { PUBLIC_API_ORIGIN } from "@/lib/constants";
import {
  getMaintenanceErrorContext,
  MAINTENANCE_PATH,
  shouldRedirectToMaintenance,
} from "@/lib/maintenance-paths";
import type { ChatUnreadSummary } from "@/types/chat";

type ChatSocketContextValue = {
  socket: Socket | null;
  connected: boolean;
  reconnecting: boolean;
};

const ChatSocketContext = createContext<ChatSocketContextValue | null>(null);

export function ChatSocketProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (loading || !user?.id) {
      setSocket(null);
      setConnected(false);
      setReconnecting(false);
      return;
    }

    const nextSocket = io(`${PUBLIC_API_ORIGIN}/chat`, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    nextSocket.on("connect", () => {
      setConnected(true);
      setReconnecting(false);
    });
    nextSocket.on("disconnect", () => {
      setConnected(false);
      setReconnecting(true);
    });
    nextSocket.io.on("reconnect", () => {
      setConnected(true);
      setReconnecting(false);
      emitChatUnreadChanged();
    });
    nextSocket.io.on("reconnect_attempt", () => {
      setReconnecting(true);
    });
    const syncUnread = (payload?: Partial<ChatUnreadSummary>) => {
      emitChatUnreadChanged(payload);
    };

    nextSocket.on("conversation:updated", syncUnread);
    const handleSocketError = (payload: unknown) => {
      const maintenance = getMaintenanceErrorContext(payload);
      if (
        maintenance?.mode === "HARD" &&
        shouldRedirectToMaintenance(window.location.pathname)
      ) {
        nextSocket.disconnect();
        window.location.assign(MAINTENANCE_PATH);
      }
    };

    nextSocket.on("socketError", handleSocketError);

    setSocket(nextSocket);

    return () => {
      nextSocket.off("conversation:updated", syncUnread);
      nextSocket.off("socketError", handleSocketError);
      nextSocket.disconnect();
      setSocket(null);
      setConnected(false);
      setReconnecting(false);
    };
  }, [loading, user?.id]);

  const value = useMemo(
    () => ({ socket, connected, reconnecting }),
    [socket, connected, reconnecting],
  );

  return (
    <ChatSocketContext.Provider value={value}>
      {children}
    </ChatSocketContext.Provider>
  );
}

export function useChatSocket() {
  const value = useContext(ChatSocketContext);
  if (!value) {
    throw new Error("useChatSocket must be used inside ChatSocketProvider");
  }
  return value;
}
