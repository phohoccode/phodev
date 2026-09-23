/**
 * Helper functions to map backend status/enum values to Vietnamese labels
 */

import { VI } from "./vi";

/**
 * Maps order status from backend to Vietnamese label
 */
export function getOrderStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    pending: VI.STATUS.PENDING_PAYMENT,
    paid: VI.STATUS.PAID,
    cancelled: VI.STATUS.CANCELLED,
    refunded: VI.STATUS.REFUNDED,
    shipped: VI.STATUS.SHIPPED,
    delivered: VI.STATUS.DELIVERED,
    returned: VI.STATUS.RETURNED,
    completed: VI.STATUS.COMPLETED,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/**
 * Maps payment status from backend to Vietnamese label
 */
export function getPaymentStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    pending: VI.STATUS.PENDING,
    awaiting_confirmation: VI.MESSAGES.PAYMENT_CHECKING,
    success: VI.STATUS.SUCCESS,
    failed: VI.STATUS.FAILED,
    processing: VI.STATUS.PROCESSING,
    completed: VI.STATUS.COMPLETED,
    cancelled: VI.STATUS.CANCELLED,
    refunded: VI.STATUS.REFUNDED,
    expired: VI.MESSAGES.PAYMENT_EXPIRED,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/**
 * Maps product status from backend to Vietnamese label
 */
export function getProductStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    draft: VI.STATUS.DRAFT,
    pending: VI.STATUS.PENDING,
    approved: VI.STATUS.APPROVED,
    rejected: VI.STATUS.REJECTED,
    published: VI.STATUS.PUBLISHED,
    hidden: VI.STATUS.HIDDEN,
    admin_hidden: "Bị quản trị viên ẩn",
    active: VI.STATUS.ACTIVE,
    inactive: VI.STATUS.INACTIVE,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/**
 * Maps user status from backend to Vietnamese label
 */
export function getUserStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    active: VI.STATUS.ACTIVE,
    blocked: VI.STATUS.BLOCKED,
    inactive: VI.STATUS.INACTIVE,
    pending: VI.STATUS.PENDING,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/**
 * Maps payment method from backend to Vietnamese label
 */
export function getPaymentMethodLabel(method: string): string {
  const methodMap: Record<string, string> = {
    credit_card: VI.PAYMENT.CREDIT_CARD,
    debit_card: VI.PAYMENT.DEBIT_CARD,
    bank_transfer: VI.PAYMENT.BANK_TRANSFER,
    momo: VI.PAYMENT.MOMO,
    payos: "PayOS",
    vnpay: VI.PAYMENT.VNPAY,
    paypal: VI.PAYMENT.PAYPAL,
    mock: VI.PAYMENT.MOCK,
  };

  return methodMap[method?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/**
 * Maps review status from backend to Vietnamese label
 */
export function getReviewStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    pending: VI.STATUS.PENDING,
    approved: VI.STATUS.APPROVED,
    rejected: VI.STATUS.REJECTED,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}

/** Maps seller payout request status to a Vietnamese label. */
export function getPayoutStatusLabel(status: string): string {
  const statusMap: Record<string, string> = {
    pending: "Đang chờ duyệt",
    approved: "Đã duyệt - chờ thanh toán",
    rejected: VI.STATUS.REJECTED,
    paid: "Đã thanh toán",
    cancelled: VI.STATUS.CANCELLED,
  };

  return statusMap[status?.toLowerCase()] ?? VI.MESSAGES.UNKNOWN;
}
