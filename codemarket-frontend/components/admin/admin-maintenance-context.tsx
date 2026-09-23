"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { maintenanceApi } from "@/lib/maintenance";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { MaintenanceStatus } from "@/types/maintenance";

type AdminMaintenanceContextValue = {
  status: MaintenanceStatus | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<MaintenanceStatus | null>;
  setStatus: (status: MaintenanceStatus) => void;
};

const AdminMaintenanceContext =
  createContext<AdminMaintenanceContextValue | null>(null);

export function AdminMaintenanceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const current = await maintenanceApi.adminStatus();
      setStatus(current);
      return current;
    } catch (requestError) {
      setError(
        getUserFacingErrorMessage(
          requestError,
          "Không thể tải trạng thái hệ thống.",
        ),
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ status, loading, error, refresh, setStatus }),
    [error, loading, refresh, status],
  );

  return (
    <AdminMaintenanceContext.Provider value={value}>
      {children}
    </AdminMaintenanceContext.Provider>
  );
}

export function useAdminMaintenance() {
  const value = useContext(AdminMaintenanceContext);
  if (!value) {
    throw new Error(
      "useAdminMaintenance must be used inside AdminMaintenanceProvider",
    );
  }
  return value;
}
