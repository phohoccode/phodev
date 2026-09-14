import type { AiToolName, AiToolResult } from "./tools/ai-tool.types";

export function needsGroundedRecovery(value: string | undefined) {
  return groundedRecoveryReason(value) !== undefined;
}

export type GroundedRecoveryReason =
  | "EMPTY_OUTPUT"
  | "GENERIC_OUTPUT"
  | "INTERNAL_DISCLOSURE";

export function groundedRecoveryReason(
  value: string | undefined,
): GroundedRecoveryReason | undefined {
  if (!value?.trim()) return "EMPTY_OUTPUT";
  const text = normalize(value);
  if (/\b(tool|function call|api|database|rag|feature flag)\b/u.test(text)) {
    return "INTERNAL_DISCLOSURE";
  }
  return [
    /\b(khong|chua) (the )?(lay|tim|truy xuat|kiem tra) duoc\b/u,
    /\b(khong|chua) co (du|thong tin)\b/u,
    /\bthu lai sau\b/u,
    /\blien he (bo phan )?ho tro\b/u,
    /\b(i do not know|i don t know|don t have access)\b/u,
  ].some((pattern) => pattern.test(text))
    ? "GENERIC_OUTPUT"
    : undefined;
}

export function groundedReply(
  toolName: AiToolName,
  result: AiToolResult,
): string | undefined {
  if (!result.ok || !isRecord(result.data)) return undefined;
  switch (toolName) {
    case "get_refund_policy":
    case "get_warranty_policy":
      return policyReply(result.data);
    case "search_products":
      return productSearchReply(result.data);
    case "get_product":
      return productReply(result.data);
    case "check_stock":
      return availabilityReply(result.data);
    case "search_knowledge":
      return knowledgeReply(result.data);
    case "get_my_orders":
      return ordersReply(result.data);
    case "get_order_status":
      return recordStatusReply("Đơn hàng", result.data);
    case "get_payment_status":
      return recordStatusReply("Thanh toán", result.data);
    case "get_refund_status":
      return recordStatusReply("Hoàn tiền", result.data);
    default:
      return undefined;
  }
}

function policyReply(data: Record<string, unknown>) {
  const title = text(data.title);
  const summary = text(data.summary);
  const sections = records(data.sections)
    .map((section) => {
      const sectionTitle = text(section.title);
      const content = text(section.content);
      return sectionTitle && content ? `${sectionTitle}: ${content}` : content;
    })
    .filter(isText)
    .slice(0, 3);
  const paragraphs = [
    [title, summary].filter(isText).join(": "),
    sections.join("\n"),
  ].filter(isText);
  return paragraphs.length ? paragraphs.join("\n\n") : undefined;
}

function productSearchReply(data: Record<string, unknown>) {
  const products = records(data.products).slice(0, 3);
  if (number(data.count) === 0 || products.length === 0) {
    return "Mình chưa tìm thấy sản phẩm công khai phù hợp với từ khóa này. Bạn có thể cho mình thêm tên công nghệ hoặc loại source cần tìm.";
  }
  const lines = products.map((product, index) => {
    const title = text(product.title) ?? "Sản phẩm";
    const price = number(product.price);
    const url = text(product.publicUrl);
    return `${index + 1}. ${title}${price === undefined ? "" : ` — ${formatMoney(price)}`}${url ? `\n${url}` : ""}`;
  });
  return `Mình tìm thấy ${products.length} lựa chọn phù hợp:\n${lines.join("\n")}`;
}

function productReply(data: Record<string, unknown>) {
  const title = text(data.title);
  if (!title) return undefined;
  const price = number(data.price);
  const description = text(data.shortDescription) ?? text(data.description);
  const url = text(data.publicUrl);
  return [
    `${title}${price === undefined ? "" : ` — ${formatMoney(price)}`}`,
    description,
    url,
  ]
    .filter(isText)
    .join("\n");
}

function availabilityReply(data: Record<string, unknown>) {
  const title = text(data.title) ?? "Sản phẩm này";
  const availability = text(data.availability);
  if (!availability) return undefined;
  const available = ["AVAILABLE", "IN_STOCK", "READY"].includes(
    availability.toUpperCase(),
  );
  return available
    ? `${title} hiện có file phiên bản khả dụng để giao.`
    : `${title} hiện chưa có file phiên bản khả dụng để giao.`;
}

function knowledgeReply(data: Record<string, unknown>) {
  const matches = records(data.matches)
    .map((match) => text(match.text))
    .filter(isText)
    .slice(0, 2);
  return matches.length ? matches.join("\n\n") : undefined;
}

function ordersReply(data: Record<string, unknown>) {
  const orders = records(data.orders).slice(0, 3);
  if (number(data.count) === 0 || orders.length === 0) {
    return "Tài khoản của bạn hiện chưa có đơn hàng phù hợp.";
  }
  return orders
    .map((order) => {
      const code = text(order.orderNumber) ?? "Không có mã";
      const status = text(order.status) ?? "Chưa xác định";
      const products = strings(order.products).slice(0, 3).join(", ");
      return `Đơn ${code}: ${status}${products ? ` — ${products}` : ""}`;
    })
    .join("\n");
}

function recordStatusReply(label: string, data: Record<string, unknown>) {
  const orderNumber = text(data.orderNumber);
  const status =
    text(data.paymentStatus) ?? text(data.status) ?? text(data.orderStatus);
  if (!status) return undefined;
  const product = text(data.productTitle);
  return `${label}${orderNumber ? ` ${orderNumber}` : ""}: ${status}${product ? ` — ${product}` : ""}.`;
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/đ/gu, "d")
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function records(value: unknown) {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function isText(value: string | undefined): value is string {
  return Boolean(value);
}

function formatMoney(value: number) {
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
}
