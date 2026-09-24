"use client";

import type { ReactNode } from "react";
import type { AdminChatReport, AdminChatReportStatus } from "@/types/admin";
import type { ChatMessage } from "@/types/chat";
import { formatChatTime, formatChatTimeTitle } from "@/utils/date";

export const chatReportStatusLabels: Record<AdminChatReportStatus, string> = {
  OPEN: "Đang chờ xử lý",
  PROCESSING: "Đang xử lý",
  RESOLVED: "Đã giải quyết",
  REJECTED: "Bị từ chối",
};

export function TimeText({ value }: { value?: string | null }) {
  if (!value) return <>-</>;

  return (
    <span title={formatChatTimeTitle(value)}>{formatChatTime(value)}</span>
  );
}

export function displayChatUserName(
  user?: {
    email?: string;
    fullName?: string | null;
    username?: string | null;
  } | null,
) {
  return user?.fullName || user?.username || user?.email || "-";
}

export function chatMessageRole(report: AdminChatReport, message: ChatMessage) {
  if (message.senderId === report.conversation.buyerId) return "Người mua";
  if (message.senderId === report.conversation.seller.userId) return "Người bán";
  return "Hệ thống";
}

export function InfoCard({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="text-xs font-black uppercase text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-bold text-black">{value}</p>
    </div>
  );
}
