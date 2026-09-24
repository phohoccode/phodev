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
  if (providerStatus === "EXPIRED") return "Mã thanh toán đã hết hạn";
  if (providerStatus === "PROCESSING") return "Đang kiểm tra thanh toán";
  if (paymentStatus === "failed") return "Thanh toán thất bại";
  return "Đang chờ thanh toán";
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
