import type {
  RefundSource,
  RefundMethod,
  RefundStatus,
  RefundWalletStatus,
} from "@/types/refund";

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

export function getRefundStatusLabel(status: RefundStatus) {
  return REFUND_STATUS_LABELS[status];
}

export function getRefundWalletStatusLabel(status: RefundWalletStatus) {
  return REFUND_WALLET_STATUS_LABELS[status];
}

export function getRefundSourceLabel(source: RefundSource) {
  return REFUND_SOURCE_LABELS[source];
}

export function getRefundMethodLabel(method: RefundMethod) {
  return REFUND_METHOD_LABELS[method];
}
