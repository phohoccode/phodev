import { Bell, SearchX } from "lucide-react";
import type { UserNotification } from "@/types/notification";
import {
  NotificationItem,
  NotificationItemSkeleton,
} from "./notification-item";

export function NotificationList({
  items,
  loading,
  compact = false,
  onActivate,
  emptyTitle = "Không có thông báo",
  emptyDescription = "Bạn chưa có thông báo nào.",
}: {
  items: UserNotification[];
  loading?: boolean;
  compact?: boolean;
  onActivate: (notification: UserNotification) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (loading && items.length === 0) {
    return (
      <div className="grid gap-2">
        {Array.from({ length: compact ? 3 : 5 }, (_, index) => (
          <NotificationItemSkeleton compact={compact} key={index} />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="grid min-h-40 place-items-center border-2 border-black bg-white p-5 text-center">
        {compact ? (
          <Bell className="h-8 w-8" aria-hidden="true" />
        ) : (
          <SearchX className="h-9 w-9" aria-hidden="true" />
        )}
        <p className="mt-2 text-sm font-black uppercase">{emptyTitle}</p>
        <p className="mt-1 text-xs font-semibold text-muted">
          {emptyDescription}
        </p>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <NotificationItem
          key={item.id}
          notification={item}
          onActivate={onActivate}
          compact={compact}
        />
      ))}
    </div>
  );
}
