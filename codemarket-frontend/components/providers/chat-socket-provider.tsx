"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "@/components/auth/auth-provider";
import { emitChatUnreadChanged } from "@/lib/chat-state";
import { API_ORIGIN } from "@/lib/constants";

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
    if (loading || !user) {
      setSocket(null);
      setConnected(false);
      setReconnecting(false);
      return;
    }

    const nextSocket = io(`${API_ORIGIN}/chat`, {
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
    nextSocket.on("unreadUpdated", emitChatUnreadChanged);

    setSocket(nextSocket);

    return () => {
      nextSocket.off("unreadUpdated", emitChatUnreadChanged);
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
