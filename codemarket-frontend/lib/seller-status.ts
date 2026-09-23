import type { SellerStatus } from "@/types/seller";

export const SELLER_STATUS_LABELS: Record<SellerStatus, string> = {
  pending: "Chờ xét duyệt",
  approved: "Đã duyệt",
  rejected: "Chưa được chấp thuận",
  suspended: "Tạm ngưng",
};

export const SELLER_STATUS_DESCRIPTIONS: Record<SellerStatus, string> = {
  pending:
    "Hồ sơ đang được Quản trị viên xem xét. Bạn có thể cập nhật thông tin gian hàng trong thời gian chờ duyệt.",
  approved:
    "Gian hàng đã được chấp thuận và có thể sử dụng đầy đủ các chức năng người bán.",
  rejected:
    "Hồ sơ hiện chưa được chấp thuận. Hãy kiểm tra và cập nhật thông tin gian hàng trước khi chờ xét duyệt lại.",
  suspended:
    "Hoạt động bán hàng đang bị tạm ngưng. Vui lòng liên hệ Quản trị viên nếu bạn cần hỗ trợ.",
};

export function getSellerStatusLabel(status: SellerStatus | string) {
  return SELLER_STATUS_LABELS[status as SellerStatus] ?? "Không xác định";
}

export function getSellerStatusDescription(status: SellerStatus | string) {
  return (
    SELLER_STATUS_DESCRIPTIONS[status as SellerStatus] ??
    "Chưa có thông tin về trạng thái gian hàng."
  );
}
