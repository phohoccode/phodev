"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { notificationsApi } from "@/lib/notifications";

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
  const [unreadCount, setUnreadCount] = useState<number | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const result = await notificationsApi.getUnreadCount();
      setUnreadCount(Math.max(0, result.count));
    } catch {
      setUnreadCount(null);
    }
  }, []);

  useEffect(() => {
    if (loading || !user) {
      setUnreadCount(null);
      return;
    }
    void refreshUnreadCount();
  }, [loading, refreshUnreadCount, user]);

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
