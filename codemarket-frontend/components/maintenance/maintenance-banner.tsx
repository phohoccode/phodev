"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { usePathname } from "next/navigation";
import { maintenanceApi } from "@/lib/maintenance";
import {
  MAINTENANCE_PATH,
  shouldRedirectToMaintenance,
} from "@/lib/maintenance-paths";
import {
  getMaintenanceModeBannerLabel,
  getMaintenanceScopeLabel,
} from "@/lib/maintenance-labels";
import type { MaintenanceStatus } from "@/types/maintenance";

const POLL_INTERVAL_MS = 10_000;

export function MaintenanceBanner() {
  const pathname = usePathname();
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = (await maintenanceApi.publicStatus()).maintenance;
      if (
        next.active &&
        next.mode === "HARD" &&
        shouldRedirectToMaintenance(window.location.pathname)
      ) {
        window.location.assign(MAINTENANCE_PATH);
        return;
      }
      setStatus(next);
    } catch {
      // Preserve the last known state. A status outage must not invent OFF.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    !status?.active ||
    status.mode === "HARD"
  ) {
    return null;
  }

  const partialModules = status.blockedScopes
    .map((scope) => getMaintenanceScopeLabel(scope))
    .join(", ");
  const title = getMaintenanceModeBannerLabel(status.mode);
  const description =
    status.message ||
    (status.mode === "READ_ONLY"
      ? "Hệ thống đang được bảo trì. Bạn vẫn có thể xem nội dung, nhưng các thao tác như mua hàng, đăng bán hoặc chỉnh sửa sẽ tạm thời không khả dụng."
      : `Các chức năng sau đang tạm thời không khả dụng: ${partialModules}.`);

  return (
    <aside
      aria-live="polite"
      className="border-b-2 border-black bg-cyber px-4 py-3 text-black"
    >
      <div className="mx-auto flex max-w-7xl items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black uppercase">{title}</p>
          <p className="mt-0.5 break-words text-sm font-semibold">
            {description}
          </p>
        </div>
      </div>
    </aside>
  );
}
