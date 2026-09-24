import {
  AlertTriangle,
  CheckCircle,
  Clock,
  Eye,
  EyeOff,
  FileText,
  History,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Tag,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { AdminChatReportStatus, R2CleanupJobStatus } from "@/types/admin";
import type { OrderStatus, PaymentStatus } from "@/types/order";
import type { CouponStatus } from "@/types/product";
import type {
  DisputeStatus,
  ProductReportStatus,
} from "@/types/marketplace";
import type {
  PayoutRequestStatus,
  ProductStatus,
  SellerStatus,
  SellerTransactionStatus,
} from "@/types/seller";
import type { RefundStatus, RefundWalletStatus } from "@/types/refund";
import {
  getOrderStatusLabel,
  getPaymentStatusLabel,
  getPayoutStatusLabel,
  getProductStatusLabel,
} from "@/lib/i18n/status-mapper";
import { getSellerStatusLabel } from "@/lib/seller-status";
import {
  getRefundStatusLabel,
  getRefundWalletStatusLabel,
} from "@/lib/refund-status";
import { disputeStatusLabels } from "@/components/marketplace/dispute-labels";

export type StatusVariant = "success" | "warning" | "danger" | "info" | "neutral";

export type StatusPresentation = {
  label: string;
  variant: StatusVariant;
  icon?: LucideIcon;
};

export type StatusDomain =
  | "order"
  | "payment"
  | "product"
  | "seller"
  | "refund"
  | "refund_wallet"
  | "payout"
  | "seller_transaction"
  | "dispute"
  | "product_report"
  | "review"
  | "user"
  | "category"
  | "file_state"
  | "chat_report"
  | "r2_cleanup"
  | "coupon"
  | "visibility"
  | "role"
  | "neutral";

const presentation = (
  label: string,
  variant: StatusVariant,
  icon?: LucideIcon,
): StatusPresentation => ({ label, variant, icon });

export const ORDER_STATUS_PRESENTATION = {
  pending: presentation(getOrderStatusLabel("pending"), "warning", Clock),
  paid: presentation(getOrderStatusLabel("paid"), "success", CheckCircle),
  cancelled: presentation(getOrderStatusLabel("cancelled"), "neutral", XCircle),
  refunded: presentation(getOrderStatusLabel("refunded"), "info", RotateCcw),
} satisfies Record<OrderStatus, StatusPresentation>;

export const PAYMENT_STATUS_PRESENTATION = {
  pending: presentation(getPaymentStatusLabel("pending"), "warning", Clock),
  success: presentation(getPaymentStatusLabel("success"), "success", CheckCircle),
  failed: presentation(getPaymentStatusLabel("failed"), "danger", XCircle),
  cancelled: presentation(getPaymentStatusLabel("cancelled"), "neutral", XCircle),
} satisfies Record<PaymentStatus, StatusPresentation>;

export const PRODUCT_STATUS_PRESENTATION = {
  draft: presentation(getProductStatusLabel("draft"), "neutral", FileText),
  pending: presentation(getProductStatusLabel("pending"), "warning", Clock),
  approved: presentation(getProductStatusLabel("approved"), "success", ShieldCheck),
  rejected: presentation(getProductStatusLabel("rejected"), "danger", XCircle),
  hidden: presentation(getProductStatusLabel("hidden"), "neutral", EyeOff),
  admin_hidden: presentation(getProductStatusLabel("admin_hidden"), "danger", EyeOff),
} satisfies Record<ProductStatus, StatusPresentation>;

export const SELLER_STATUS_PRESENTATION = {
  pending: presentation(getSellerStatusLabel("pending"), "warning", Clock),
  approved: presentation(getSellerStatusLabel("approved"), "success", ShieldCheck),
  rejected: presentation(getSellerStatusLabel("rejected"), "danger", XCircle),
  suspended: presentation(getSellerStatusLabel("suspended"), "danger", AlertTriangle),
} satisfies Record<SellerStatus, StatusPresentation>;

export const REFUND_STATUS_PRESENTATION = {
  REQUESTED: presentation(getRefundStatusLabel("REQUESTED"), "warning", Clock),
  APPROVED: presentation(getRefundStatusLabel("APPROVED"), "info", ShieldCheck),
  COMPLETED: presentation(getRefundStatusLabel("COMPLETED"), "success", CheckCircle),
  REJECTED: presentation(getRefundStatusLabel("REJECTED"), "danger", XCircle),
  FAILED: presentation(getRefundStatusLabel("FAILED"), "danger", XCircle),
} satisfies Record<RefundStatus, StatusPresentation>;

export const REFUND_WALLET_STATUS_PRESENTATION = {
  HELD: presentation(getRefundWalletStatusLabel("HELD"), "warning", LockKeyhole),
  MANUAL_REQUIRED: presentation(getRefundWalletStatusLabel("MANUAL_REQUIRED"), "warning", AlertTriangle),
  REVERSED: presentation(getRefundWalletStatusLabel("REVERSED"), "info", RotateCcw),
  RELEASED: presentation(getRefundWalletStatusLabel("RELEASED"), "success", CheckCircle),
} satisfies Record<RefundWalletStatus, StatusPresentation>;

const PAYOUT_LABELS: Record<PayoutRequestStatus, string> = {
  pending: getPayoutStatusLabel("pending"),
  approved: getPayoutStatusLabel("approved"),
  rejected: getPayoutStatusLabel("rejected"),
  paid: getPayoutStatusLabel("paid"),
  cancelled: getPayoutStatusLabel("cancelled"),
};

export const PAYOUT_STATUS_PRESENTATION = {
  pending: presentation(PAYOUT_LABELS.pending, "warning", Clock),
  approved: presentation(PAYOUT_LABELS.approved, "info", ShieldCheck),
  rejected: presentation(PAYOUT_LABELS.rejected, "danger", XCircle),
  paid: presentation(PAYOUT_LABELS.paid, "success", CheckCircle),
  cancelled: presentation(PAYOUT_LABELS.cancelled, "neutral", XCircle),
} satisfies Record<PayoutRequestStatus, StatusPresentation>;

const SELLER_TRANSACTION_LABELS: Record<SellerTransactionStatus, string> = {
  pending: "Đang chờ giải ngân",
  available: "Có thể rút",
  held: "Đang bị giữ",
  paid: "Đã thanh toán",
  refunded: "Đã hoàn tiền",
  cancelled: "Đã hủy",
};

export const SELLER_TRANSACTION_STATUS_PRESENTATION = {
  pending: presentation(SELLER_TRANSACTION_LABELS.pending, "warning", Clock),
  available: presentation(SELLER_TRANSACTION_LABELS.available, "success", CheckCircle),
  held: presentation(SELLER_TRANSACTION_LABELS.held, "warning", LockKeyhole),
  paid: presentation(SELLER_TRANSACTION_LABELS.paid, "success", CheckCircle),
  refunded: presentation(SELLER_TRANSACTION_LABELS.refunded, "info", RotateCcw),
  cancelled: presentation(SELLER_TRANSACTION_LABELS.cancelled, "neutral", XCircle),
} satisfies Record<SellerTransactionStatus, StatusPresentation>;

export const DISPUTE_STATUS_PRESENTATION = {
  open: presentation(disputeStatusLabels.open, "warning", MessageCircle),
  in_review: presentation(disputeStatusLabels.in_review, "warning", LoaderCircle),
  resolved: presentation(disputeStatusLabels.resolved, "success", CheckCircle),
  rejected: presentation(disputeStatusLabels.rejected, "danger", XCircle),
} satisfies Record<DisputeStatus, StatusPresentation>;

const PRODUCT_REPORT_LABELS: Record<ProductReportStatus, string> = {
  pending: "Đang chờ xử lý",
  reviewing: "Đang xem xét",
  resolved: "Đã xử lý",
  rejected: "Bị từ chối",
};

export const PRODUCT_REPORT_STATUS_PRESENTATION = {
  pending: presentation(PRODUCT_REPORT_LABELS.pending, "warning", Clock),
  reviewing: presentation(PRODUCT_REPORT_LABELS.reviewing, "warning", LoaderCircle),
  resolved: presentation(PRODUCT_REPORT_LABELS.resolved, "success", CheckCircle),
  rejected: presentation(PRODUCT_REPORT_LABELS.rejected, "danger", XCircle),
} satisfies Record<ProductReportStatus, StatusPresentation>;

export const REVIEW_STATUS_PRESENTATION = {
  visible: presentation("Hiển thị", "success", Eye),
  hidden: presentation("Đã ẩn", "neutral", EyeOff),
} as const;

export const USER_STATUS_PRESENTATION = {
  active: presentation("Đang hoạt động", "success", CheckCircle),
  blocked: presentation("Đã khóa", "danger", XCircle),
  inactive: presentation("Không hoạt động", "neutral", EyeOff),
} as const;

export const CATEGORY_STATUS_PRESENTATION = {
  active: presentation("Đang hoạt động", "success", CheckCircle),
  hidden: presentation("Đã ẩn", "neutral", EyeOff),
} as const;

export const FILE_STATE_PRESENTATION = {
  current: presentation("Hiện tại", "success", CheckCircle),
  historical: presentation("Lịch sử", "neutral", History),
} as const;

export const COUPON_STATUS_PRESENTATION = {
  ACTIVE: presentation("Hoạt động", "success", CheckCircle),
  PAUSED: presentation("Tạm dừng", "neutral", Clock),
  SCHEDULED: presentation("Sắp diễn ra", "info", Clock),
  EXPIRED: presentation("Hết hạn", "neutral", Clock),
  SOLD_OUT: presentation("Hết lượt", "neutral", Tag),
} satisfies Record<CouponStatus, StatusPresentation>;

export const VISIBILITY_PRESENTATION = {
  public: presentation("Công khai", "info", Eye),
  hidden: presentation("Ẩn mã", "neutral", EyeOff),
} as const;

export const CHAT_REPORT_STATUS_PRESENTATION = {
  OPEN: presentation("Đang chờ xử lý", "warning", MessageCircle),
  PROCESSING: presentation("Đang xử lý", "info", LoaderCircle),
  RESOLVED: presentation("Đã xử lý", "success", CheckCircle),
  REJECTED: presentation("Bị từ chối", "danger", XCircle),
} satisfies Record<AdminChatReportStatus, StatusPresentation>;

export const R2_CLEANUP_STATUS_PRESENTATION = {
  PENDING: presentation("Đang chờ kiểm tra", "warning", Clock),
  PROCESSING: presentation("Đang xử lý", "info", LoaderCircle),
  SUCCEEDED: presentation("Đã xóa", "success", CheckCircle),
  FAILED: presentation("Chưa xóa được", "danger", XCircle),
  SKIPPED_REFERENCED: presentation("Chưa xóa vì tệp còn được dùng", "neutral", EyeOff),
} satisfies Record<R2CleanupJobStatus, StatusPresentation>;

export const ROLE_PRESENTATION = {
  ADMIN: presentation("Quản trị viên", "info", ShieldCheck),
  SELLER: presentation("Người bán", "info", UserRound),
  USER: presentation("Người dùng", "info", UserRound),
} as const;

const DOMAIN_MAPS: Record<StatusDomain, Record<string, StatusPresentation>> = {
  order: ORDER_STATUS_PRESENTATION,
  payment: PAYMENT_STATUS_PRESENTATION,
  product: PRODUCT_STATUS_PRESENTATION,
  seller: SELLER_STATUS_PRESENTATION,
  refund: REFUND_STATUS_PRESENTATION,
  refund_wallet: REFUND_WALLET_STATUS_PRESENTATION,
  payout: PAYOUT_STATUS_PRESENTATION,
  seller_transaction: SELLER_TRANSACTION_STATUS_PRESENTATION,
  dispute: DISPUTE_STATUS_PRESENTATION,
  product_report: PRODUCT_REPORT_STATUS_PRESENTATION,
  review: REVIEW_STATUS_PRESENTATION,
  user: USER_STATUS_PRESENTATION,
  category: CATEGORY_STATUS_PRESENTATION,
  file_state: FILE_STATE_PRESENTATION,
  chat_report: CHAT_REPORT_STATUS_PRESENTATION,
  r2_cleanup: R2_CLEANUP_STATUS_PRESENTATION,
  coupon: COUPON_STATUS_PRESENTATION,
  visibility: VISIBILITY_PRESENTATION,
  role: ROLE_PRESENTATION,
  neutral: {},
};

export function getStatusPresentation(
  domain: StatusDomain | undefined,
  value: string,
): StatusPresentation | undefined {
  if (!domain) return undefined;
  const map = DOMAIN_MAPS[domain];
  return map[value] ?? map[value.toLowerCase()] ?? map[value.toUpperCase()];
}

export function getStatusLabel(
  domain: StatusDomain,
  value: string | null | undefined,
) {
  if (!value) return "Không xác định";
  return getStatusPresentation(domain, value)?.label ?? "Không xác định";
}

export function neutralStatusPresentation(label: string): StatusPresentation {
  return presentation(label, "neutral", Tag);
}
