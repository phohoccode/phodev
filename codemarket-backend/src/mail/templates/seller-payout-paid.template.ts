import { renderBaseEmailTemplate } from "./base-email.template";

export type SellerPayoutPaidTemplateParams = {
  sellerName: string;
  payoutCode: string;
  amount: number;
  bankName: string;
  accountNumberMasked: string;
  accountHolder: string;
  paidAt: Date | string;
  payoutUrl: string;
  appName?: string;
};

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: Date | string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}

export function renderSellerPayoutPaidTemplate(
  params: SellerPayoutPaidTemplateParams,
) {
  return renderBaseEmailTemplate({
    appName: params.appName,
    title: "Yêu cầu rút tiền đã được chuyển khoản thành công",
    preheader: `Yêu cầu rút tiền ${params.payoutCode} đã được thanh toán.`,
    heading: "Rút tiền thành công",
    intro: `Chào ${params.sellerName}, yêu cầu rút tiền của bạn đã được chuyển khoản thành công.`,
    body: [
      `Mã yêu cầu: ${params.payoutCode}.`,
      `Số tiền đã chuyển: ${formatVnd(params.amount)}.`,
      `Ngân hàng: ${params.bankName}.`,
      `Số tài khoản: ${params.accountNumberMasked}.`,
      `Tên chủ tài khoản: ${params.accountHolder}.`,
      `Thời gian xử lý: ${formatDate(params.paidAt)}.`,
      `Trạng thái: Đã thanh toán.`,
    ].join(" "),
    ctaLabel: "Xem lịch sử rút tiền",
    ctaUrl: params.payoutUrl,
    note: "Nếu thông tin chuyển khoản chưa khớp với tài khoản ngân hàng của bạn, vui lòng liên hệ quản trị viên.",
  });
}

export function renderSellerPayoutPaidText(
  params: SellerPayoutPaidTemplateParams,
) {
  return [
    `Chào ${params.sellerName},`,
    "Yêu cầu rút tiền của bạn đã được chuyển khoản thành công.",
    `Mã yêu cầu: ${params.payoutCode}`,
    `Số tiền đã chuyển: ${formatVnd(params.amount)}`,
    `Ngân hàng: ${params.bankName}`,
    `Số tài khoản: ${params.accountNumberMasked}`,
    `Tên chủ tài khoản: ${params.accountHolder}`,
    `Thời gian xử lý: ${formatDate(params.paidAt)}`,
    "Trạng thái: Đã thanh toán",
    `Xem lịch sử rút tiền: ${params.payoutUrl}`,
    "Đây là email tự động, vui lòng không trả lời.",
  ].join("\n");
}
