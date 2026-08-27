"use client";

import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  notificationsApi,
  NOTIFICATIONS_CHANGED_EVENT,
} from "@/lib/notifications";
import type { UserNotification } from "@/types/notification";
import { cn } from "@/lib/utils";
import { useNotifications } from "./notification-provider";
import { NotificationDropdown } from "./notification-dropdown";

export function NotificationBell({ className }: { className?: string }) {
  const router = useRouter();
  const { unreadCount, setUnreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function closeOnOutside(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    const refresh = () => {
      if (open) void loadRecent();
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () =>
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
  }, [open]);

  async function loadRecent() {
    setLoading(true);
    setError("");
    try {
      const result = await notificationsApi.getNotifications({ limit: 10 });
      setItems(result.items);
    } catch {
      setError("Không thể tải thông báo. Thử lại sau.");
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void loadRecent();
  }

  async function activate(notification: UserNotification) {
    if (!notification.readAt) {
      setItems((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, readAt: new Date().toISOString() }
            : item,
        ),
      );
      setUnreadCount((count) =>
        count == null ? count : Math.max(0, count - 1),
      );
      void notificationsApi.markRead(notification.id).catch(() => {
        void loadRecent();
        void notificationsApi
          .getUnreadCount()
          .then((result) => setUnreadCount(Math.max(0, result.count)))
          .catch(() => undefined);
      });
    }
    setOpen(false);
    if (notification.href) router.push(notification.href);
  }

  async function markAll() {
    if (!unreadCount) return;
    const previous = items;
    setItems((current) =>
      current.map((item) => ({
        ...item,
        readAt: item.readAt ?? new Date().toISOString(),
      })),
    );
    setUnreadCount(0);
    try {
      await notificationsApi.markAllRead();
    } catch {
      setItems(previous);
      void loadRecent();
      void notificationsApi
        .getUnreadCount()
        .then((result) => setUnreadCount(Math.max(0, result.count)))
        .catch(() => undefined);
    }
  }

  const badge =
    unreadCount != null && unreadCount > 0
      ? unreadCount > 99
        ? "99+"
        : String(unreadCount)
      : null;
  return (
    <div ref={wrapperRef} className={cn("relative shrink-0", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-label="Thông báo"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative flex h-11 w-11 items-center justify-center border-2 border-black bg-white shadow-[3px_3px_0_#000] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-paper focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 active:translate-x-0.5 active:translate-y-0.5 active:shadow-brutal-sm"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {badge ? (
          <span
            className="absolute -right-2 -top-2 grid min-h-5 min-w-5 place-items-center border-2 border-black bg-punch px-1 text-[10px] font-black leading-none shadow-[2px_2px_0_#000]"
            aria-label={`${badge} thông báo chưa đọc`}
          >
            {badge}
          </span>
        ) : null}
      </button>
      {open ? (
        <NotificationDropdown
          items={items}
          loading={loading}
          error={error}
          unreadCount={unreadCount ?? 0}
          onActivate={activate}
          onMarkAll={() => void markAll()}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
