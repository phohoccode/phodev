"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { maintenanceApi } from "@/lib/maintenance";
import type { MaintenanceStatus } from "@/types/maintenance";

export function MaintenanceRetry({
  initialStatus,
}: {
  initialStatus: MaintenanceStatus;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  async function retry() {
    setChecking(true);
    setError("");
    try {
      const response = await maintenanceApi.publicStatus();
      if (!response.maintenance.enabled) {
        window.location.assign("/");
        return;
      }
      setStatus(response.maintenance);
    } catch {
      setError(
        "Chưa thể kiểm tra trạng thái hệ thống. Vui lòng thử lại sau ít phút.",
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      {status.message ? (
        <p className="mt-5 whitespace-pre-wrap break-words border-2 border-black bg-white p-4 text-sm font-bold leading-7 shadow-brutal-sm sm:text-base">
          {status.message}
        </p>
      ) : (
        <p className="mt-5 text-sm font-bold leading-7 text-black sm:text-base">
          Hệ thống đang bảo trì. Vui lòng quay lại sau.
        </p>
      )}

      {status.endsAt ? (
        <div className="mt-5 border-2 border-black bg-cyber p-4 shadow-brutal-sm">
          <p className="text-xs font-black uppercase text-black">
            Thời gian dự kiến hoàn tất
          </p>
          <time
            className="mt-1 block break-words text-lg font-black text-black"
            dateTime={status.endsAt}
          >
            {formatDateTime(status.endsAt)}
          </time>
        </div>
      ) : null}

      {error ? (
        <p className="mt-4 border-2 border-black bg-punch p-3 text-sm font-black text-black shadow-brutal-sm">
          {error}
        </p>
      ) : null}

      <Button
        type="button"
        variant="yellow"
        className="mt-6 w-full sm:w-auto"
        onClick={() => void retry()}
        disabled={checking}
      >
        <RefreshCw
          aria-hidden="true"
          className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
        />
        {checking ? "Đang kiểm tra..." : "Thử lại"}
      </Button>
    </>
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Đang cập nhật";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}
