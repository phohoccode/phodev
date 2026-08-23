import type {
  RefundSource,
  RefundMethod,
  RefundStatus,
  RefundWalletStatus,
} from "@/types/refund";
import { formatStatus } from "@/lib/utils";

const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  REQUESTED: "Đang chờ xử lý",
  APPROVED: "Đã chấp thuận - chờ hoàn tiền",
  COMPLETED: "Đã hoàn tiền",
  REJECTED: "Bị từ chối",
  FAILED: "Hoàn tiền gặp lỗi",
};

const REFUND_WALLET_STATUS_LABELS: Record<RefundWalletStatus, string> = {
  HELD: "Đã giữ tiền người bán",
  MANUAL_REQUIRED: "Cần đối soát thủ công",
  REVERSED: "Đã thu hồi tiền người bán",
  RELEASED: "Đã trả lại tiền giữ",
};

const REFUND_SOURCE_LABELS: Record<RefundSource, string> = {
  BUYER_REQUEST: "Yêu cầu từ người mua",
  DISPUTE: "Từ tranh chấp",
  LATE_PAYMENT: "Thanh toán đến sau khi hủy",
  ADMIN: "Admin khởi tạo",
};

const REFUND_METHOD_LABELS: Record<RefundMethod, string> = {
  ORIGINAL_PAYMENT: "Hoàn về nguồn thanh toán gốc",
  MANUAL_BANK_TRANSFER: "Chuyển khoản thủ công",
};

const REFUND_PROVIDER_LABELS: Record<string, string> = {
  manual: "Thủ công",
};

const REFUND_PROVIDER_STATUS_LABELS: Record<string, string> = {
  awaiting_admin_review: "Chờ Admin xử lý",
  manual_refund_required: "Cần hoàn tiền thủ công",
  pending: "Đang chờ xử lý",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
  completed: "Đã hoàn tất",
  failed: "Thất bại",
  cancelled: "Đã hủy",
};

function getMappedLabel(
  value: string | null | undefined,
  labels: Record<string, string>,
) {
  if (!value) return "-";
  return labels[value] ?? labels[value.toLowerCase()] ?? formatStatus(value);
}

export function getRefundStatusLabel(status: RefundStatus | string) {
  return getMappedLabel(status, REFUND_STATUS_LABELS);
}

export function getRefundWalletStatusLabel(
  status: RefundWalletStatus | string,
) {
  return getMappedLabel(status, REFUND_WALLET_STATUS_LABELS);
}

export function getRefundSourceLabel(source: RefundSource | string) {
  return getMappedLabel(source, REFUND_SOURCE_LABELS);
}

export function getRefundMethodLabel(method: RefundMethod | string) {
  return getMappedLabel(method, REFUND_METHOD_LABELS);
}

export function getRefundProviderLabel(provider?: string | null) {
  return getMappedLabel(provider, REFUND_PROVIDER_LABELS);
}

export function getRefundProviderStatusLabel(status?: string | null) {
  return getMappedLabel(status, REFUND_PROVIDER_STATUS_LABELS);
}
