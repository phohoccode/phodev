import { renderBaseEmailTemplate } from "./base-email.template";

export type SellerSaleSuccessItem = {
  productName: string;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
};

export type SellerSaleSuccessTemplateParams = {
  sellerName: string;
  orderCode: string;
  items: SellerSaleSuccessItem[];
  transactionDate: Date | string;
  revenueUrl: string;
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

function summary(params: SellerSaleSuccessTemplateParams) {
  const grossAmount = params.items.reduce((sum, item) => sum + item.grossAmount, 0);
  const platformFee = params.items.reduce((sum, item) => sum + item.platformFee, 0);
  const netAmount = params.items.reduce((sum, item) => sum + item.netAmount, 0);
  const productNames = params.items.map((item) => item.productName).join(", ");

  return {
    grossAmount,
    platformFee,
    netAmount,
    productNames,
  };
}

export function renderSellerSaleSuccessTemplate(
  params: SellerSaleSuccessTemplateParams,
) {
  const data = summary(params);

  return renderBaseEmailTemplate({
    appName: params.appName,
    title: "Bạn có đơn hàng mới trên PHODEV.STORE",
    preheader: `Đơn hàng ${params.orderCode} vừa thanh toán thành công.`,
    heading: "Bạn có đơn hàng mới",
    intro: `Chào ${params.sellerName}, sản phẩm của bạn vừa được bán thành công trên PHODEV.STORE.`,
    body: [
      `Sản phẩm: ${data.productNames}.`,
      `Mã đơn hàng: ${params.orderCode}.`,
      `Giá bán: ${formatVnd(data.grossAmount)}.`,
      `Phí nền tảng: ${formatVnd(data.platformFee)}.`,
      `Seller thực nhận: ${formatVnd(data.netAmount)}.`,
      `Trạng thái tiền: Đang chờ duyệt.`,
      `Thời gian giao dịch: ${formatDate(params.transactionDate)}.`,
    ].join(" "),
    ctaLabel: "Xem doanh thu",
    ctaUrl: params.revenueUrl,
    note: "Khoản tiền bán hàng đang ở trạng thái chờ duyệt trước khi trở thành số dư khả dụng.",
  });
}

export function renderSellerSaleSuccessText(
  params: SellerSaleSuccessTemplateParams,
) {
  const data = summary(params);
  return [
    `Chào ${params.sellerName},`,
    "Sản phẩm của bạn vừa được bán thành công trên PHODEV.STORE.",
    `Sản phẩm: ${data.productNames}`,
    `Mã đơn hàng: ${params.orderCode}`,
    `Giá bán: ${formatVnd(data.grossAmount)}`,
    `Phí nền tảng: ${formatVnd(data.platformFee)}`,
    `Seller thực nhận: ${formatVnd(data.netAmount)}`,
    "Trạng thái tiền: Đang chờ duyệt",
    `Thời gian giao dịch: ${formatDate(params.transactionDate)}`,
    `Xem doanh thu: ${params.revenueUrl}`,
    "Đây là email tự động, vui lòng không trả lời.",
  ].join("\n");
}
