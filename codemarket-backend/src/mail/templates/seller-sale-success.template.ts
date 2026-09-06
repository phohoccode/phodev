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

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatVnd(amount: number) {
  return `${new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0,
  }).format(amount)}đ`;
}

function formatDate(value: Date | string) {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).formatToParts(new Date(value));
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("hour")}:${get("minute")} ${get("day")}/${get("month")}/${get("year")}`;
}

function summary(params: SellerSaleSuccessTemplateParams) {
  const grossAmount = params.items.reduce(
    (sum, item) => sum + item.grossAmount,
    0,
  );
  const platformFee = params.items.reduce(
    (sum, item) => sum + item.platformFee,
    0,
  );
  const netAmount = params.items.reduce((sum, item) => sum + item.netAmount, 0);

  return {
    grossAmount,
    platformFee,
    netAmount,
  };
}

function row(label: string, value: string, highlight = false) {
  const background = highlight ? "#fff3b0" : "#ffffff";
  return `
    <tr>
      <td style="width:42%;padding:12px 14px;border-bottom:2px solid #111111;background:${background};font-size:13px;line-height:1.45;font-weight:900;text-transform:uppercase;color:#111111;vertical-align:top;word-break:break-word;">
        ${escapeHtml(label)}
      </td>
      <td style="padding:12px 14px;border-bottom:2px solid #111111;background:${background};font-size:14px;line-height:1.55;font-weight:${highlight ? "900" : "700"};color:#111111;vertical-align:top;word-break:break-word;">
        ${escapeHtml(value)}
      </td>
    </tr>`;
}

function renderInfoTable(rows: string[]) {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:2px solid #111111;background:#ffffff;box-shadow:5px 5px 0 #111111;margin:0 0 18px 0;">
      ${rows.join("")}
    </table>`;
}

function renderItems(params: SellerSaleSuccessTemplateParams) {
  const date = formatDate(params.transactionDate);

  return params.items
    .map((item, index) => {
      const title =
        params.items.length > 1
          ? `Sản phẩm ${index + 1}`
          : "Thông tin giao dịch";
      return `
        <div style="margin:0 0 18px 0;">
          <div style="display:inline-block;border:2px solid #111111;background:#ffd84d;padding:8px 12px;box-shadow:3px 3px 0 #111111;font-size:13px;font-weight:900;text-transform:uppercase;color:#111111;margin:0 0 10px 0;">
            ${escapeHtml(title)}
          </div>
          ${renderInfoTable([
            row("Sản phẩm", item.productName),
            row("Mã đơn hàng", params.orderCode),
            row("Giá bán", formatVnd(item.grossAmount)),
            row("Phí nền tảng", formatVnd(item.platformFee)),
            row("Người bán thực nhận", formatVnd(item.netAmount), true),
            row("Trạng thái tiền", "Đang chờ duyệt"),
            row("Thời gian giao dịch", date),
          ])}
        </div>`;
    })
    .join("");
}

function renderSummary(params: SellerSaleSuccessTemplateParams) {
  if (params.items.length <= 1) return "";
  const data = summary(params);

  return `
    <div style="margin:4px 0 22px 0;">
      <div style="display:inline-block;border:2px solid #111111;background:#111111;color:#ffffff;padding:8px 12px;box-shadow:3px 3px 0 #ffd84d;font-size:13px;font-weight:900;text-transform:uppercase;margin:0 0 10px 0;">
        Tổng kết đơn hàng
      </div>
      ${renderInfoTable([
        row("Tổng giá bán", formatVnd(data.grossAmount)),
        row("Tổng phí nền tảng", formatVnd(data.platformFee)),
        row("Tổng thực nhận", formatVnd(data.netAmount), true),
      ])}
    </div>`;
}

export function renderSellerSaleSuccessTemplate(
  params: SellerSaleSuccessTemplateParams,
) {
  const bodyHtml = `
    <div style="margin:0 0 22px 0;font-family:'Plus Jakarta Sans','Segoe UI',Arial,'Noto Sans',Helvetica,sans-serif;">
      ${renderItems(params)}
      ${renderSummary(params)}
    </div>`;

  return renderBaseEmailTemplate({
    appName: params.appName,
    title: "Bạn có đơn hàng mới trên PHODEV.",
    preheader: `Đơn hàng ${params.orderCode} vừa thanh toán thành công.`,
    heading: "Bạn có đơn hàng mới",
    intro: `Chào ${params.sellerName}, sản phẩm của bạn vừa được bán thành công trên PHODEV.`,
    body: "",
    bodyHtml,
    ctaLabel: "Xem doanh thu",
    ctaUrl: params.revenueUrl,
    note: "Khoản tiền bán hàng đang ở trạng thái chờ duyệt trước khi trở thành số dư khả dụng.",
  });
}

export function renderSellerSaleSuccessText(
  params: SellerSaleSuccessTemplateParams,
) {
  const date = formatDate(params.transactionDate);
  const lines = [
    `Chào ${params.sellerName},`,
    "Sản phẩm của bạn vừa được bán thành công trên PHODEV.",
    "",
  ];

  params.items.forEach((item, index) => {
    if (params.items.length > 1) {
      lines.push(`Sản phẩm ${index + 1}`);
    }
    lines.push(
      `Sản phẩm: ${item.productName}`,
      `Mã đơn hàng: ${params.orderCode}`,
      `Giá bán: ${formatVnd(item.grossAmount)}`,
      `Phí nền tảng: ${formatVnd(item.platformFee)}`,
      `Tiền thực nhận: ${formatVnd(item.netAmount)}`,
      "Trạng thái tiền: Đang chờ duyệt",
      `Thời gian giao dịch: ${date}`,
      "",
    );
  });

  if (params.items.length > 1) {
    const data = summary(params);
    lines.push(
      "Tổng kết đơn hàng",
      `Tổng giá bán: ${formatVnd(data.grossAmount)}`,
      `Tổng phí nền tảng: ${formatVnd(data.platformFee)}`,
      `Tổng thực nhận: ${formatVnd(data.netAmount)}`,
      "",
    );
  }

  lines.push(
    `Xem doanh thu: ${params.revenueUrl}`,
    "Đây là email tự động, vui lòng không trả lời.",
  );

  return lines.join("\n");
}
