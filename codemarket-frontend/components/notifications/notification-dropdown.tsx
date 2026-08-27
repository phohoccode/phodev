"use client";

import Link from "next/link";
import { CheckCheck, X } from "lucide-react";
import type { UserNotification } from "@/types/notification";
import { buttonClassName } from "@/components/ui/button";
import { NotificationList } from "./notification-list";

export function NotificationDropdown({
  items,
  loading,
  error,
  unreadCount,
  onActivate,
  onMarkAll,
  onClose,
}: {
  items: UserNotification[];
  loading: boolean;
  error: string;
  unreadCount: number;
  onActivate: (notification: UserNotification) => void;
  onMarkAll: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Thông báo gần đây"
      className="absolute right-0 top-14 z-50 w-[min(24rem,calc(100vw-1.5rem))] border-2 border-black bg-white p-2 shadow-brutal sm:p-3"
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-black px-1 pb-2">
        <h2 className="text-sm font-black uppercase">Thông báo</h2>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center border-2 border-black bg-surface hover:bg-acid"
          aria-label="Đóng thông báo"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 max-h-[min(28rem,calc(100vh-12rem))] overflow-y-auto">
        {error ? (
          <p className="border-2 border-black bg-punch p-3 text-xs font-bold">
            {error}
          </p>
        ) : (
          <NotificationList
            items={items}
            loading={loading}
            compact
            onActivate={onActivate}
            emptyDescription="Bạn không có thông báo mới."
          />
        )}
      </div>
      <div className="mt-3 grid gap-2 border-t-2 border-black pt-3">
        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={onMarkAll}
          className="inline-flex items-center justify-center gap-2 border-2 border-black bg-paper px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:bg-acid disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          Đánh dấu tất cả đã đọc
        </button>
        <Link
          href="/notifications"
          onClick={onClose}
          className={buttonClassName("secondary", "h-10 w-full")}
        >
          Xem tất cả thông báo
        </Link>
      </div>
    </div>
  );
}
