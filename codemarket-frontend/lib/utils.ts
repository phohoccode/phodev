import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const unitIndex = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** unitIndex;
  return `${new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: value >= 10 || unitIndex === 0 ? 0 : 1,
  }).format(value)} ${units[unitIndex]}`;
}

function formatCompactUnit(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: value >= 10 ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatCompactCurrency(value: number) {
  const absolute = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (absolute >= 1_000_000_000) {
    return `${sign}${formatCompactUnit(absolute / 1_000_000_000)} tỷ đ`;
  }

  if (absolute >= 1_000_000) {
    return `${sign}${formatCompactUnit(absolute / 1_000_000)} triệu đ`;
  }

  return formatCurrency(value);
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function formatStatus(value?: string | null) {
  const labels: Record<string, string> = {
    user: "Người dùng",
    seller: "Người bán",
    seller_transaction: "Giao dịch người bán",
    admin: "Quản trị viên",
    active: "Hoạt động",
    blocked: "Đã khóa",
    visible: "Hiển thị",
    hidden: "Đã ẩn",
    admin_hidden: "Bị quản trị viên ẩn",
    inactive: "Không hoạt động",
    draft: "Bản nháp",
    published: "Đã xuất bản",
    pending: "Chờ duyệt",
    available: "Đã khả dụng",
    held: "Bị giữ",
    approved: "Đã duyệt",
    rejected: "Từ chối",
    paid: "Đã thanh toán",
    cancelled: "Đã hủy",
    refunded: "Đã hoàn tiền",
    shipped: "Đã gửi",
    delivered: "Đã giao",
    returned: "Đã trả lại",
    pending_payment: "Đang chờ thanh toán",
    success: "Thành công",
    failed: "Thất bại",
    reviewing: "Đang xem xét",
    resolved: "Đã xử lý",
    copyright: "Vi phạm bản quyền",
    broken_file: "Tệp lỗi/không đúng mô tả",
    spam_or_scam: "Spam/lừa đảo",
    inappropriate: "Nội dung không phù hợp",
    other: "Lý do khác",
    open: "Mở",
    in_review: "Đang xem xét",
    requested: "Đang chờ xử lý",
    completed: "Đã hoàn tiền",
    processing: "Đang xử lý",
    awaiting_admin_review: "Chờ Quản trị viên xử lý",
    manual_refund_required: "Cần hoàn tiền thủ công",
    manual: "Thủ công",
    manual_required: "Cần kiểm tra thủ công",
    reversed: "Đã thu hồi",
    released: "Đã giải phóng",
    buyer_request: "Yêu cầu từ người mua",
    dispute: "Từ tranh chấp",
    late_payment: "Thanh toán đến sau khi hủy",
    sale: "Bán hàng",
    payout: "Rút tiền",
    refund: "Hoàn tiền",
    adjustment: "Điều chỉnh",
  };

  return value ? (labels[value.toLowerCase()] ?? "Không xác định") : "Không xác định";
}

export const neo = {
  card: "neo-card",
  cardHover: "neo-card neo-card-hover",
  panel: "neo-panel",
  focus:
    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
};
