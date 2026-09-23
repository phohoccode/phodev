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
import { sellerApi } from "@/lib/seller";
import { getUserFacingErrorMessage } from "@/lib/api";
import { SELLER_ACTION_COUNTS_CHANGED_EVENT } from "@/lib/seller-action-counts";

export type SellerActionCounts = {
  disputes: number;
  productsNeedAttention: number;
};

type SellerActionCountsContextValue = {
  counts: SellerActionCounts | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const SellerActionCountsContext =
  createContext<SellerActionCountsContextValue | null>(null);

export function SellerActionCountsProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<SellerActionCounts | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);
  const latestRequestRef = useRef(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++latestRequestRef.current;
    if (!loadedRef.current) setLoading(true);
    try {
      const nextCounts = await sellerApi.actionCounts();
      if (requestId !== latestRequestRef.current) return;
      setCounts(nextCounts);
      setError(null);
      loadedRef.current = true;
    } catch (refreshError) {
      if (requestId === latestRequestRef.current) {
        setError(
          getUserFacingErrorMessage(
            refreshError,
            "Không thể tải số lượng công việc người bán.",
          ),
        );
      }
    } finally {
      if (requestId === latestRequestRef.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [enabled, pathname, refresh]);

  useEffect(() => {
    if (!enabled) return;
    const handleFocus = () => void refresh();
    const handleCountsChanged = () => void refresh();
    const pollingId = window.setInterval(() => void refresh(), 60_000);

    window.addEventListener("focus", handleFocus);
    window.addEventListener(
      SELLER_ACTION_COUNTS_CHANGED_EVENT,
      handleCountsChanged,
    );

    return () => {
      window.clearInterval(pollingId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(
        SELLER_ACTION_COUNTS_CHANGED_EVENT,
        handleCountsChanged,
      );
    };
  }, [enabled, refresh]);

  return (
    <SellerActionCountsContext.Provider
      value={{ counts, loading, error, refresh }}
    >
      {children}
    </SellerActionCountsContext.Provider>
  );
}

export function useSellerActionCounts() {
  const value = useContext(SellerActionCountsContext);
  if (!value) {
    throw new Error(
      "useSellerActionCounts must be used within SellerActionCountsProvider",
    );
  }
  return value;
}
