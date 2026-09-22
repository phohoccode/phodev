"use client";

import { CheckCheck, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  notificationsApi,
  NOTIFICATIONS_CHANGED_EVENT,
} from "@/lib/notifications";
import type { UserNotification } from "@/types/notification";
import { NotificationList } from "./notification-list";
import { useNotifications } from "./notification-provider";

export function NotificationCenter() {
  const router = useRouter();
  const { unreadCount, setUnreadCount } = useNotifications();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async (nextPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const result = await notificationsApi.getNotifications({
          page: nextPage,
          limit: 20,
          unread: unreadOnly,
        });
        setItems((current) =>
          append ? [...current, ...result.items] : result.items,
        );
        setPage(result.page);
        setHasNext(result.hasNext);
      } catch {
        setError("Không thể tải thông báo. Thử lại sau.");
      } finally {
        if (append) setLoadingMore(false);
        else setLoading(false);
      }
    },
    [unreadOnly],
  );

  useEffect(() => {
    void load(1, false);
  }, [load]);

  useEffect(() => {
    const refresh = () => void load(1, false);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () =>
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
  }, [load]);

  async function activate(notification: UserNotification) {
    if (!notification.readAt) {
      const readAt = new Date().toISOString();
      setItems((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, readAt } : item,
        ),
      );
      setUnreadCount((count) =>
        count == null ? count : Math.max(0, count - 1),
      );
      try {
        await notificationsApi.markRead(notification.id);
      } catch {
        void load(1, false);
        void notificationsApi
          .getUnreadCount()
          .then((result) => setUnreadCount(Math.max(0, result.count)))
          .catch(() => setUnreadCount(null));
      }
    }
    if (notification.href) router.push(notification.href);
  }

  async function markAll() {
    if (unreadCount === 0) return;
    const previous = items;
    const readAt = new Date().toISOString();
    setItems((current) =>
      current.map((item) => ({ ...item, readAt: item.readAt ?? readAt })),
    );
    setUnreadCount(0);
    try {
      await notificationsApi.markAllRead();
    } catch {
      setItems(previous);
      void load(1, false);
      void notificationsApi
        .getUnreadCount()
        .then((result) => setUnreadCount(Math.max(0, result.count)))
        .catch(() => setUnreadCount(null));
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="neo-panel mb-5 bg-acid p-5 sm:p-6">
        <p className="text-sm font-black uppercase">Trung tâm tài khoản</p>
        <h1 className="mt-2 neo-page-title">Thông báo</h1>
        <p className="mt-2 text-sm font-semibold">
          Cập nhật mới nhất về đơn hàng, sản phẩm và tài khoản của bạn.
        </p>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={unreadOnly ? "secondary" : "yellow"}
          onClick={() => setUnreadOnly(false)}
          aria-pressed={!unreadOnly}
          className={`h-auto py-2 ${!unreadOnly ? "bg-acid" : "bg-white"}`}
        >
          Tất cả
        </Button>
        <Button
          type="button"
          variant={unreadOnly ? "yellow" : "secondary"}
          onClick={() => setUnreadOnly(true)}
          aria-pressed={unreadOnly}
          className={`h-auto py-2 ${unreadOnly ? "bg-acid" : "bg-white"}`}
        >
          Chưa đọc
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="ml-auto h-auto py-2"
          disabled={unreadCount === 0 || unreadCount === null}
          onClick={() => void markAll()}
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" /> Đánh dấu tất cả
        </Button>
      </div>
      {error ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-2 border-black bg-punch p-4">
          <p className="text-sm font-bold">{error}</p>
          <Button
            type="button"
            variant="secondary"
            className="h-10"
            onClick={() => void load(1, false)}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Thử lại
          </Button>
        </div>
      ) : null}
      <NotificationList
        items={items}
        loading={loading}
        onActivate={activate}
        emptyTitle={
          unreadOnly ? "Không có thông báo chưa đọc" : "Không có thông báo"
        }
        emptyDescription={
          unreadOnly
            ? "Bạn đã đọc tất cả thông báo."
            : "Các cập nhật mới sẽ xuất hiện tại đây."
        }
      />
      {hasNext ? (
        <Button
          type="button"
          variant="secondary"
          className="mx-auto mt-5"
          disabled={loadingMore}
          onClick={() => void load(page + 1, true)}
        >
          {loadingMore ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
          )}
          {loadingMore ? "Đang tải..." : "Tải thêm"}
        </Button>
      ) : null}
    </div>
  );
}
