"use client";

import {
  AlertTriangle,
  Bell,
  CreditCard,
  Package,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Store,
  Tags,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserNotification } from "@/types/notification";

const icons = {
  order: ReceiptText,
  refund: RotateCcw,
  dispute: ShieldCheck,
  product: Package,
  payout: Wallet,
  seller: Store,
  voucher: Tags,
} as const;

function NotificationIcon({ type }: { type: string }) {
  const key = type.toLowerCase();
  const Icon =
    key === "shop_new_product"
      ? icons.product
      : key === "shop_new_voucher"
        ? icons.voucher
        : key.startsWith("order_")
          ? icons.order
          : key.startsWith("refund_")
            ? icons.refund
            : key.startsWith("dispute_")
              ? icons.dispute
              : key.startsWith("product_")
                ? icons.product
                : key.startsWith("payout_")
                  ? icons.payout
                  : key.startsWith("seller_") || key === "new_sale"
                    ? icons.seller
                    : Bell;
  return <Icon aria-hidden="true" className="h-5 w-5" />;
}

export function formatNotificationTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "Vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  if (hours < 48) return "Hôm qua";
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
    new Date(timestamp),
  );
}

export function NotificationItem({
  notification,
  onActivate,
  compact = false,
}: {
  notification: UserNotification;
  onActivate: (notification: UserNotification) => void;
  compact?: boolean;
}) {
  const unread = !notification.readAt;
  return (
    <button
      type="button"
      onClick={() => onActivate(notification)}
      className={cn(
        "flex w-full min-w-0 items-start gap-3 border-2 border-black p-3 text-left transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid",
        unread ? "bg-paper" : "bg-white",
        compact ? "p-2.5" : "p-3 sm:p-4",
      )}
      aria-label={
        notification.href
          ? `${notification.title}, mở chi tiết`
          : notification.title
      }
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center border-2 border-black shadow-brutal-sm",
          unread ? "bg-acid" : "bg-surface",
        )}
      >
        <NotificationIcon type={notification.type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 break-words text-sm leading-5 text-black",
              unread ? "font-black" : "font-bold",
            )}
          >
            {notification.title}
          </span>
          {unread ? (
            <span
              aria-label="Chưa đọc"
              className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-black bg-punch"
            />
          ) : null}
        </span>
        <span className="mt-1 block break-words text-xs font-semibold leading-5 text-muted sm:text-sm">
          {notification.message}
        </span>
        <span className="mt-2 block text-[11px] font-black uppercase text-muted">
          {formatNotificationTime(notification.createdAt)}
        </span>
      </span>
    </button>
  );
}

export function NotificationItemSkeleton({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 border-2 border-black bg-white p-3",
        compact && "p-2.5",
      )}
      aria-hidden="true"
    >
      <div className="h-10 w-10 shrink-0 animate-pulse border-2 border-black bg-paper" />
      <div className="min-w-0 flex-1 space-y-2 py-1">
        <div className="h-4 w-2/3 animate-pulse bg-acid" />
        <div className="h-3 w-full animate-pulse bg-paper" />
        <div className="h-3 w-1/3 animate-pulse bg-paper" />
      </div>
    </div>
  );
}
