import type { StatusVariant } from "@/components/status-badge";

export function orderStatusLabel(status: string): string {
  return ({ pending: "Đang chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" } as Record<string, string>)[status] ?? "Không xác định";
}

export function orderStatusVariant(status: string): StatusVariant {
  if (status === "paid") return "success";
  if (status === "pending") return "warning";
  if (status === "refunded") return "info";
  if (status === "cancelled") return "danger";
  return "neutral";
}

export function refundStatusLabel(status: string): string {
  return ({ REQUESTED: "Đang chờ xử lý", APPROVED: "Đã duyệt - chờ hoàn tiền", COMPLETED: "Đã hoàn tiền", REJECTED: "Bị từ chối", FAILED: "Hoàn tiền chưa thành công" } as Record<string, string>)[status] ?? "Không xác định";
}

export function refundStatusVariant(status: string): StatusVariant {
  if (status === "COMPLETED") return "success";
  if (status === "APPROVED" || status === "REQUESTED") return "warning";
  if (status === "REJECTED" || status === "FAILED") return "danger";
  return "neutral";
}

export function disputeStatusLabel(status: string): string {
  return ({ open: "Đang mở", in_review: "Đang xem xét", resolved: "Đã xử lý", rejected: "Bị từ chối" } as Record<string, string>)[status] ?? "Không xác định";
}

export function disputeStatusVariant(status: string): StatusVariant {
  if (status === "resolved") return "success";
  if (status === "rejected") return "danger";
  if (status === "in_review") return "warning";
  return "info";
}
