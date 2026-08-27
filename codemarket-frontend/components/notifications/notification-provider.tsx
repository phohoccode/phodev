"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useChatSocket } from "@/components/providers/chat-socket-provider";
import {
  notificationsApi,
  NOTIFICATIONS_CHANGED_EVENT,
} from "@/lib/notifications";

type NotificationContextValue = {
  unreadCount: number | null;
  setUnreadCount: React.Dispatch<React.SetStateAction<number | null>>;
  refreshUnreadCount: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(
  null,
);

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { socket } = useChatSocket();
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const reconcileTimer = useRef<number | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const result = await notificationsApi.getUnreadCount();
      setUnreadCount(Math.max(0, result.count));
    } catch {
      setUnreadCount(null);
    }
  }, []);

  const scheduleReconciliation = useCallback(() => {
    if (reconcileTimer.current) window.clearTimeout(reconcileTimer.current);
    reconcileTimer.current = window.setTimeout(() => {
      void refreshUnreadCount();
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
    }, 250);
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (loading || !user) {
      setUnreadCount(null);
      return;
    }
    void refreshUnreadCount();
  }, [loading, refreshUnreadCount, user]);

  useEffect(() => {
    if (!user?.id || !socket) return;
    socket.on("notification:new", scheduleReconciliation);
    socket.on("connect", scheduleReconciliation);
    socket.io.on("reconnect", scheduleReconciliation);
    const onFocus = () => scheduleReconciliation();
    const onVisibility = () => {
      if (document.visibilityState === "visible") scheduleReconciliation();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    scheduleReconciliation();
    return () => {
      socket.off("notification:new", scheduleReconciliation);
      socket.off("connect", scheduleReconciliation);
      socket.io.off("reconnect", scheduleReconciliation);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [scheduleReconciliation, socket, user?.id]);

  useEffect(
    () => () => {
      if (reconcileTimer.current) window.clearTimeout(reconcileTimer.current);
    },
    [],
  );

  const value = useMemo(
    () => ({ unreadCount, setUnreadCount, refreshUnreadCount }),
    [refreshUnreadCount, unreadCount],
  );
  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const value = useContext(NotificationContext);
  if (!value)
    throw new Error(
      "useNotifications must be used inside NotificationProvider",
    );
  return value;
}
