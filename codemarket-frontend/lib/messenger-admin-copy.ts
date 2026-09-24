import { getUserFacingErrorMessage } from "@/lib/api";
import type {
  MessengerConversationStatus,
  MessengerHandoffReason,
  MessengerMessageSender,
} from "@/types/messenger-admin";

export const MESSENGER_CONVERSATION_STATUSES = [
  "AI_ACTIVE",
  "HUMAN_REQUIRED",
  "HUMAN_ACTIVE",
  "PAUSED",
  "CLOSED",
] as const satisfies readonly MessengerConversationStatus[];

const conversationStatusLabels: Record<MessengerConversationStatus, string> = {
  AI_ACTIVE: "Đang hỗ trợ tự động",
  HUMAN_REQUIRED: "Chờ nhân viên hỗ trợ",
  HUMAN_ACTIVE: "Nhân viên đang hỗ trợ",
  PAUSED: "Hỗ trợ tự động đang tạm dừng",
  CLOSED: "Đã kết thúc",
};

const handoffReasonLabels: Record<MessengerHandoffReason, string> = {
  CUSTOMER_REQUEST: "Khách yêu cầu gặp nhân viên",
  PAYMENT_ISSUE: "Vấn đề thanh toán",
  REFUND_ISSUE: "Yêu cầu hoàn tiền",
  DISPUTE: "Tranh chấp",
  ACCOUNT_ISSUE: "Vấn đề tài khoản",
  PRODUCT_ISSUE: "Vấn đề sản phẩm",
  AI_UNCERTAIN: "Cần nhân viên hỗ trợ",
  ABUSE_OR_ESCALATION: "Cần ưu tiên xử lý",
  OTHER: "Vấn đề khác",
};

const messageSenderLabels: Record<MessengerMessageSender, string> = {
  CUSTOMER: "Khách",
  AI: "Hỗ trợ tự động",
  ADMIN: "Nhân viên hỗ trợ",
  SYSTEM: "Thông báo tự động",
};

const deliveryStatusLabels: Record<string, string> = {
  RECEIVED: "Đã nhận",
  PENDING: "Đang gửi",
  SENT: "Đã gửi",
  FAILED: "Gửi thất bại",
};

const linkStatusLabels: Record<string, string> = {
  LINKED: "Đã liên kết tài khoản",
  UNLINKED: "Chưa liên kết tài khoản",
  PENDING: "Đang chờ liên kết",
  REVOKED: "Liên kết đã bị thu hồi",
};

export function getMessengerConversationStatusLabel(status: string) {
  return Object.prototype.hasOwnProperty.call(conversationStatusLabels, status)
    ? conversationStatusLabels[status as MessengerConversationStatus]
    : "Không xác định";
}

export function getMessengerHandoffReasonLabel(reason: string) {
  return Object.prototype.hasOwnProperty.call(handoffReasonLabels, reason)
    ? handoffReasonLabels[reason as MessengerHandoffReason]
    : "Không xác định";
}

export function getMessengerMessageSenderLabel(sender: string) {
  return Object.prototype.hasOwnProperty.call(messageSenderLabels, sender)
    ? messageSenderLabels[sender as MessengerMessageSender]
    : "Không xác định";
}

export function getMessengerDeliveryStatusLabel(status: string) {
  return Object.prototype.hasOwnProperty.call(deliveryStatusLabels, status)
    ? deliveryStatusLabels[status]
    : "Không xác định";
}

export function getMessengerLinkStatusLabel(status: string) {
  return Object.prototype.hasOwnProperty.call(linkStatusLabels, status)
    ? linkStatusLabels[status]
    : "Không xác định";
}

export function getMessengerAdminErrorMessage(
  error: unknown,
  fallback: string,
) {
  return getUserFacingErrorMessage(error, fallback);
}
