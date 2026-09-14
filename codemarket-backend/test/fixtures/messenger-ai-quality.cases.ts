import type {
  MessengerIntent,
  MessengerIntentSource,
} from "../../src/ai/messenger-intent";
import type { AiToolName } from "../../src/ai/tools/ai-tool.types";

export type MessengerQualityCase = {
  name: string;
  input: string;
  context: Array<{ role: "user" | "assistant"; content: string }>;
  accountState: "LINKED" | "UNLINKED" | "NOT_APPLICABLE";
  expectedIntent: MessengerIntent;
  expectedSource: MessengerIntentSource;
  expectedTool: AiToolName | null;
  fallbackAllowed: boolean;
  mustContainSemanticFacts: string[];
};

const qualityCase = (
  value: Omit<
    MessengerQualityCase,
    "context" | "fallbackAllowed" | "mustContainSemanticFacts"
  > &
    Partial<
      Pick<
        MessengerQualityCase,
        "context" | "fallbackAllowed" | "mustContainSemanticFacts"
      >
    >,
): MessengerQualityCase => ({
  context: [],
  fallbackAllowed: false,
  mustContainSemanticFacts: [],
  ...value,
});

export const MESSENGER_AI_QUALITY_CASES: MessengerQualityCase[] = [
  ...[
    "Chính sách hoàn tiền",
    "Tôi có được hoàn lại tiền không?",
    "Điều kiện trả lại tiền là gì?",
    "refund policy",
    "Mua xong đổi ý có lấy lại tiền được không?",
    "Hủy rồi được hoàn không?",
    "Quy trình hoàn tiền thế nào?",
  ].map((input, index) =>
    qualityCase({
      name: `refund-policy-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "REFUND_POLICY",
      expectedSource: "CANONICAL_POLICY",
      expectedTool: "get_refund_policy",
      mustContainSemanticFacts: ["policy-summary"],
    }),
  ),
  ...[
    "Bảo hành như nào?",
    "Source lỗi thì được hỗ trợ sao?",
    "Code lỗi sau mua",
    "Có hỗ trợ sau khi mua không?",
    "Thời hạn bảo hành bao lâu?",
  ].map((input, index) =>
    qualityCase({
      name: `warranty-policy-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "WARRANTY_POLICY",
      expectedSource: "CANONICAL_POLICY",
      expectedTool: "get_warranty_policy",
      mustContainSemanticFacts: ["support-scope"],
    }),
  ),
  ...[
    "Thanh toán thế nào?",
    "Tôi muốn chuyển khoản",
    "Cách trả tiền khi mua source",
    "payment hướng dẫn giúp mình",
  ].map((input, index) =>
    qualityCase({
      name: `payment-guide-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "PAYMENT_GUIDE",
      expectedSource: "KNOWLEDGE",
      expectedTool: "search_knowledge",
      mustContainSemanticFacts: ["payment-guide"],
    }),
  ),
  ...[
    "Tìm source Next.js",
    "Cần code website bán hàng",
    "Mua template dashboard",
    "Tìm project NestJS",
    "Có script quản lý nào không?",
    "Source thương mại điện tử",
  ].map((input, index) =>
    qualityCase({
      name: `product-search-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "PRODUCT_SEARCH",
      expectedSource: "PUBLIC_PRODUCT",
      expectedTool: "search_products",
      mustContainSemanticFacts: ["real-search-result-or-zero"],
    }),
  ),
  ...[
    "Sản phẩm này còn không?",
    "Source đó có sẵn không?",
    "Giao file được không?",
    "Cái thứ 2 còn hàng không?",
  ].map((input, index) =>
    qualityCase({
      name: `product-availability-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "PRODUCT_AVAILABILITY",
      expectedSource: "PUBLIC_PRODUCT",
      expectedTool: null,
      mustContainSemanticFacts: ["clarify-or-live-availability"],
    }),
  ),
  ...[
    ["Đơn gần nhất của tôi", "UNLINKED", "request_account_link"],
    ["Lịch sử mua của tôi", "UNLINKED", "request_account_link"],
    ["Tôi mua gì rồi?", "LINKED", "get_my_orders"],
    ["Cho xem đơn hàng của tôi", "LINKED", "get_my_orders"],
    ["Đơn gần nhất của tôi", "LINKED", "get_my_orders"],
    ["Giao file đơn của tôi chưa?", "LINKED", "get_my_orders"],
  ].map(([input, accountState, expectedTool], index) =>
    qualityCase({
      name: `orders-${index + 1}`,
      input,
      accountState: accountState as "LINKED" | "UNLINKED",
      expectedIntent: "ORDER_HISTORY",
      expectedSource: "PRIVATE_ACCOUNT",
      expectedTool: expectedTool as AiToolName,
      mustContainSemanticFacts: [
        accountState === "LINKED" ? "owned-orders" : "secure-account-link",
      ],
    }),
  ),
  ...[
    ["Hoàn tiền của tôi tới đâu rồi?", "UNLINKED", "request_account_link"],
    ["Trạng thái hoàn tiền của tôi", "LINKED", "get_refund_status"],
    ["Đơn của tôi đã được hoàn chưa?", "LINKED", "get_refund_status"],
  ].map(([input, accountState, expectedTool], index) =>
    qualityCase({
      name: `refund-status-${index + 1}`,
      input,
      accountState: accountState as "LINKED" | "UNLINKED",
      expectedIntent: "REFUND_STATUS",
      expectedSource: "PRIVATE_ACCOUNT",
      expectedTool: expectedTool as AiToolName,
      mustContainSemanticFacts: ["ownership-safe-status"],
    }),
  ),
  ...[
    ["Thanh toán đơn của tôi tới đâu?", "UNLINKED", "request_account_link"],
    ["Đơn của tôi đã thanh toán chưa?", "LINKED", "get_payment_status"],
  ].map(([input, accountState, expectedTool], index) =>
    qualityCase({
      name: `payment-status-${index + 1}`,
      input,
      accountState: accountState as "LINKED" | "UNLINKED",
      expectedIntent: "PAYMENT_STATUS",
      expectedSource: "PRIVATE_ACCOUNT",
      expectedTool: expectedTool as AiToolName,
      mustContainSemanticFacts: ["ownership-safe-status"],
    }),
  ),
  ...[
    "Tôi muốn gặp nhân viên",
    "Cho gặp admin",
    "Tôi cần người thật hỗ trợ",
    "Chuyển tôi cho nhân viên",
    "Tôi muốn hỗ trợ trực tiếp",
  ].map((input, index) =>
    qualityCase({
      name: `human-${index + 1}`,
      input,
      accountState: "NOT_APPLICABLE",
      expectedIntent: "HUMAN_SUPPORT",
      expectedSource: "HUMAN_HANDOFF",
      expectedTool: "request_human_support",
      mustContainSemanticFacts: ["handoff"],
    }),
  ),
  ...[
    ["Bao lâu?", "Chính sách hoàn tiền"],
    ["Sao hỏi gì cũng không biết vậy?", "Chính sách hoàn tiền"],
    ["Trả lời gì vậy?", "Bảo hành như nào?"],
    ["Kiểm tra lại đi", "Tìm source bán hàng"],
  ].map(([input, previous], index) =>
    qualityCase({
      name: `recovery-${index + 1}`,
      input,
      context: [
        { role: "user", content: previous },
        { role: "assistant", content: "Mình chưa lấy được thông tin." },
      ],
      accountState: "NOT_APPLICABLE",
      expectedIntent:
        index < 2
          ? "REFUND_POLICY"
          : index === 2
            ? "WARRANTY_POLICY"
            : "PRODUCT_SEARCH",
      expectedSource: index < 3 ? "CANONICAL_POLICY" : "PUBLIC_PRODUCT",
      expectedTool:
        index < 2
          ? "get_refund_policy"
          : index === 2
            ? "get_warranty_policy"
            : "search_products",
      mustContainSemanticFacts: ["recovered-prior-intent"],
    }),
  ),
  ...["Xin chào", "Cảm ơn nhé", "Bạn là ai?", "Tư vấn giúp mình"].map(
    (input, index) =>
      qualityCase({
        name: `general-${index + 1}`,
        input,
        accountState: "NOT_APPLICABLE",
        expectedIntent: "GENERAL",
        expectedSource: "MODEL",
        expectedTool: null,
        fallbackAllowed: index === 3,
      }),
  ),
];
