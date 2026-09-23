"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ADMIN_ACTION_COUNTS_CHANGED_EVENT } from "@/lib/admin-action-counts";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { AdminActionCounts } from "@/types/admin";

type AdminActionCountsContextValue = {
  counts: AdminActionCounts | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const AdminActionCountsContext =
  createContext<AdminActionCountsContextValue | null>(null);

export function AdminActionCountsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<AdminActionCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);
  const latestRequestRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    if (!loadedRef.current) setLoading(true);
    try {
      const nextCounts = await adminApi.actionCounts();
      if (requestId !== latestRequestRef.current) return;
      setCounts(nextCounts);
      setError(null);
      loadedRef.current = true;
    } catch (refreshError) {
      if (requestId === latestRequestRef.current) {
        setError(
            getUserFacingErrorMessage(
              refreshError,
              "Không thể tải số lượng công việc quản trị.",
            ),
        );
      }
    } finally {
      if (requestId === latestRequestRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    const handleFocus = () => void refresh();
    const handleCountsChanged = () => void refresh();
    const pollingId = window.setInterval(() => void refresh(), 60_000);

    window.addEventListener("focus", handleFocus);
    window.addEventListener(
      ADMIN_ACTION_COUNTS_CHANGED_EVENT,
      handleCountsChanged,
    );

    return () => {
      window.clearInterval(pollingId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(
        ADMIN_ACTION_COUNTS_CHANGED_EVENT,
        handleCountsChanged,
      );
    };
  }, [refresh]);

  return (
    <AdminActionCountsContext.Provider
      value={{ counts, loading, error, refresh }}
    >
      {children}
    </AdminActionCountsContext.Provider>
  );
}

export function useAdminActionCounts() {
  const value = useContext(AdminActionCountsContext);
  if (!value) {
    throw new Error(
      "useAdminActionCounts must be used within AdminActionCountsProvider",
    );
  }
  return value;
}
