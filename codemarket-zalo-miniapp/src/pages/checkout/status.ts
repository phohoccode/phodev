export type PaymentStatusVariant =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "info";

export function paymentStatusLabel(
  orderStatus: string,
  paymentStatus?: string,
  providerStatus?: string,
): string {
  if (orderStatus === "refunded") return "Đã hoàn tiền";
  if (orderStatus === "cancelled") return "Đã hủy";
  if (orderStatus === "paid" || paymentStatus === "success")
    return "Đã thanh toán";
  if (providerStatus === "CANCELLED" || paymentStatus === "cancelled")
    return "Đã hủy";
  if (providerStatus === "EXPIRED") return "Đã hết hạn";
  if (providerStatus === "PROCESSING") return "Đang xác nhận";
  if (paymentStatus === "failed") return "Phiên thanh toán đã kết thúc";
  return "Chờ thanh toán";
}

export function paymentStatusVariant(
  orderStatus: string,
  paymentStatus?: string,
  providerStatus?: string,
): PaymentStatusVariant {
  if (orderStatus === "refunded") return "neutral";
  if (orderStatus === "paid" || paymentStatus === "success") return "success";
  if (
    orderStatus === "cancelled" ||
    paymentStatus === "failed" ||
    paymentStatus === "cancelled"
  )
    return "danger";
  if (
    providerStatus === "CANCELLED" ||
    providerStatus === "FAILED" ||
    providerStatus === "EXPIRED"
  )
    return "danger";
  if (providerStatus === "PROCESSING") return "info";
  return "warning";
}
