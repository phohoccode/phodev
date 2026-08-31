import type { StatusVariant } from "@/components/status-badge";

export function orderStatusLabel(status: string): string {
  return ({ pending: "Chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" } as Record<string, string>)[status] ?? "Đang cập nhật";
}

export function orderStatusVariant(status: string): StatusVariant {
  if (status === "paid") return "success";
  if (status === "pending") return "warning";
  if (status === "refunded") return "info";
  if (status === "cancelled") return "danger";
  return "neutral";
}

export function refundStatusLabel(status: string): string {
  return ({ REQUESTED: "Đang chờ xử lý", APPROVED: "Đã được duyệt", COMPLETED: "Đã hoàn tiền", REJECTED: "Đã từ chối", FAILED: "Cần xử lý thêm" } as Record<string, string>)[status] ?? "Đang cập nhật";
}

export function refundStatusVariant(status: string): StatusVariant {
  if (status === "COMPLETED") return "success";
  if (status === "APPROVED" || status === "REQUESTED") return "warning";
  if (status === "REJECTED" || status === "FAILED") return "danger";
  return "neutral";
}

export function disputeStatusLabel(status: string): string {
  return ({ open: "Đang xử lý", in_review: "Đang được xem xét", resolved: "Đã giải quyết", rejected: "Không được chấp thuận" } as Record<string, string>)[status] ?? "Đang cập nhật";
}

export function disputeStatusVariant(status: string): StatusVariant {
  if (status === "resolved") return "success";
  if (status === "rejected") return "danger";
  if (status === "in_review") return "warning";
  return "info";
}
