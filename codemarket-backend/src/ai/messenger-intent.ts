import type { AiToolName } from "./tools/ai-tool.types";

export type MessengerIntent =
  | "REFUND_POLICY"
  | "WARRANTY_POLICY"
  | "PRODUCT_SEARCH"
  | "PRODUCT_AVAILABILITY"
  | "ORDER_HISTORY"
  | "ORDER_STATUS"
  | "PAYMENT_GUIDE"
  | "PAYMENT_STATUS"
  | "REFUND_STATUS"
  | "HUMAN_SUPPORT"
  | "GENERAL";

export type MessengerIntentSource =
  | "CANONICAL_POLICY"
  | "PUBLIC_PRODUCT"
  | "KNOWLEDGE"
  | "PRIVATE_ACCOUNT"
  | "ACCOUNT_LINK"
  | "HUMAN_HANDOFF"
  | "MODEL";

export type MessengerIntentDecision = {
  intent: MessengerIntent;
  source: MessengerIntentSource;
  preferredTool?: AiToolName;
  allowedTools: AiToolName[];
  secondaryIntents: MessengerIntent[];
  recoveredFromHistory: boolean;
  confidence: "HIGH" | "MEDIUM" | "LOW";
};

type ResolveIntentInput = {
  text: string;
  recentMessages?: Array<{ role: "user" | "assistant"; content: string }>;
  accountLinked: boolean;
  availableTools: readonly string[];
  trustedIntent?: MessengerIntent;
};

/**
 * A deliberately small, high-confidence routing layer. It only selects a
 * source; business facts and final wording remain owned by tools and the model.
 */
export function resolveMessengerIntent(
  input: ResolveIntentInput,
): MessengerIntentDecision {
  const available = new Set(input.availableTools);
  let route = input.trustedIntent
    ? trustedRoute(input.trustedIntent)
    : classify(input.text);
  let recoveredFromHistory = false;

  if (
    !input.trustedIntent &&
    route.intent === "GENERAL" &&
    shouldRecover(input.text)
  ) {
    const previous = [...(input.recentMessages ?? [])]
      .reverse()
      .filter((message) => message.role === "user")
      .map((message) => classify(message.content))
      .find((candidate) => candidate.intent !== "GENERAL");
    if (previous) {
      route = previous;
      recoveredFromHistory = true;
    }
  }

  const preferredTool = selectTool(
    route.intent,
    input.accountLinked,
    available,
  );
  const secondaryIntents = secondaryIntentsFor(input.text, route.intent);
  const allowedTools = uniqueTools(
    [route.intent, ...secondaryIntents]
      .map((intent) => selectTool(intent, input.accountLinked, available))
      .filter((tool): tool is AiToolName => Boolean(tool)),
  );
  return {
    ...route,
    ...(preferredTool ? { preferredTool } : {}),
    allowedTools,
    secondaryIntents,
    recoveredFromHistory,
  };
}

export function normalizeMessengerText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/đ/gu, "d")
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function classify(
  value: string,
): Omit<
  MessengerIntentDecision,
  "preferredTool" | "allowedTools" | "secondaryIntents" | "recoveredFromHistory"
> {
  const text = normalizeMessengerText(value);
  if (!text) return general();

  if (
    matches(text, [
      /\bgap (admin|nhan vien|nguoi that)\b/u,
      /\bcan (gap )?(admin|nhan vien|nguoi that)\b/u,
      /\b(noi chuyen|chat) voi (admin|nhan vien|nguoi that)\b/u,
      /\bho tro truc tiep\b/u,
      /\bchuyen .{0,16}(admin|nhan vien|nguoi that)\b/u,
    ])
  ) {
    return high("HUMAN_SUPPORT", "HUMAN_HANDOFF");
  }

  const refund = matches(text, [
    /\bhoan tien\b/u,
    /\bhoan lai tien\b/u,
    /\btra lai tien\b/u,
    /\brefund\b/u,
    /\blay lai tien\b/u,
    /\bduoc hoan (chua|khong)\b/u,
    /\bhoan chua\b/u,
    /\bhuy .{0,24} duoc hoan\b/u,
  ]);
  const status = matches(text, [
    /\b(trang thai|tinh trang|den dau|bao gio|khi nao)\b/u,
    /\b(da|chua) (duoc )?(hoan|thanh toan|giao)\b/u,
  ]);
  const personal = matches(text, [
    /\b(cua toi|don toi|toi mua|lich su mua|gan nhat)\b/u,
    /\bma don\b/u,
  ]);

  if (refund && (status || personal)) {
    return high("REFUND_STATUS", "PRIVATE_ACCOUNT");
  }
  if (refund) return high("REFUND_POLICY", "CANONICAL_POLICY");

  if (
    matches(text, [
      /\bbao hanh\b/u,
      /\b(source|code) loi\b/u,
      /\bloi sau (khi )?mua\b/u,
      /\bho tro sau (khi )?mua\b/u,
    ])
  ) {
    return high("WARRANTY_POLICY", "CANONICAL_POLICY");
  }

  const payment = matches(text, [
    /\bthanh toan\b/u,
    /\btra tien\b/u,
    /\bchuyen khoan\b/u,
    /\bpayment\b/u,
  ]);
  if (payment && (status || personal)) {
    return high("PAYMENT_STATUS", "PRIVATE_ACCOUNT");
  }
  if (payment) return high("PAYMENT_GUIDE", "KNOWLEDGE");

  const order = matches(text, [
    /\bdon hang\b/u,
    /\btrang thai don\b/u,
    /\bdon cua toi\b/u,
    /\bdon gan nhat\b/u,
    /\blich su mua\b/u,
    /\btoi mua gi roi\b/u,
    /\bgiao file (chua|roi chua)\b/u,
  ]);
  if (order && status && /\b(ma don|don [a-z0-9-]{4,})\b/u.test(text)) {
    return high("ORDER_STATUS", "PRIVATE_ACCOUNT");
  }
  if (order) return high("ORDER_HISTORY", "PRIVATE_ACCOUNT");

  if (
    matches(text, [
      /\bcon (hang|khong)\b/u,
      /\bco san khong\b/u,
      /\bgiao file duoc khong\b/u,
      /\bcai thu \d+ .{0,20} con\b/u,
      /\bavailability\b/u,
    ])
  ) {
    return {
      intent: "PRODUCT_AVAILABILITY",
      source: "PUBLIC_PRODUCT",
      confidence: "MEDIUM",
    };
  }

  if (
    matches(text, [
      /\b(tim|kiem|can|mua) .{0,30}\b(source|code|template|project|script)\b/u,
      /\b(source|code|template|project|script) .{1,50}\b/u,
    ])
  ) {
    return high("PRODUCT_SEARCH", "PUBLIC_PRODUCT");
  }

  return general();
}

function trustedRoute(
  intent: MessengerIntent,
): Omit<
  MessengerIntentDecision,
  "preferredTool" | "allowedTools" | "secondaryIntents" | "recoveredFromHistory"
> {
  const source: MessengerIntentSource =
    intent === "PRODUCT_SEARCH" || intent === "PRODUCT_AVAILABILITY"
      ? "PUBLIC_PRODUCT"
      : intent === "PAYMENT_GUIDE"
        ? "KNOWLEDGE"
        : intent === "HUMAN_SUPPORT"
          ? "HUMAN_HANDOFF"
          : intent === "REFUND_POLICY" || intent === "WARRANTY_POLICY"
            ? "CANONICAL_POLICY"
            : intent === "GENERAL"
              ? "MODEL"
              : "PRIVATE_ACCOUNT";
  return { intent, source, confidence: "HIGH" };
}

function secondaryIntentsFor(
  value: string,
  primary: MessengerIntent,
): MessengerIntent[] {
  const text = normalizeMessengerText(value);
  const intents: MessengerIntent[] = [];
  const add = (intent: MessengerIntent, relevant: boolean) => {
    if (relevant && intent !== primary) intents.push(intent);
  };
  const refund = /\b(hoan tien|hoan lai tien|refund|lay lai tien)\b/u.test(
    text,
  );
  const warranty =
    /\b(bao hanh|(source|code).{0,30} loi|loi sau khi mua|ho tro sau khi mua)\b/u.test(
      text,
    );
  const order =
    /\b(don hang|don cua toi|ma don|toi mua|mua .{0,20} hom qua|lich su mua)\b/u.test(
      text,
    );
  const productSearch =
    /\b(tim|kiem|can|mua) .{0,30}\b(source|code|template|project|script)\b/u.test(
      text,
    );

  add("REFUND_POLICY", refund);
  add("WARRANTY_POLICY", warranty);
  add("ORDER_HISTORY", order && primary !== "ORDER_STATUS");
  add("PRODUCT_SEARCH", productSearch && !order && !refund && !warranty);
  return [...new Set(intents)];
}

function uniqueTools(tools: AiToolName[]) {
  return [...new Set(tools)];
}

function selectTool(
  intent: MessengerIntent,
  accountLinked: boolean,
  available: ReadonlySet<string>,
): AiToolName | undefined {
  const privateOrLink = (privateTool: AiToolName) =>
    accountLinked && available.has(privateTool)
      ? privateTool
      : available.has("request_account_link")
        ? ("request_account_link" as const)
        : undefined;

  const candidate: AiToolName | undefined =
    intent === "REFUND_POLICY"
      ? "get_refund_policy"
      : intent === "WARRANTY_POLICY"
        ? "get_warranty_policy"
        : intent === "PRODUCT_SEARCH"
          ? "search_products"
          : intent === "PAYMENT_GUIDE"
            ? "search_knowledge"
            : intent === "ORDER_HISTORY"
              ? privateOrLink("get_my_orders")
              : intent === "ORDER_STATUS"
                ? privateOrLink("get_order_status")
                : intent === "PAYMENT_STATUS"
                  ? privateOrLink("get_payment_status")
                  : intent === "REFUND_STATUS"
                    ? privateOrLink("get_refund_status")
                    : intent === "HUMAN_SUPPORT"
                      ? "request_human_support"
                      : undefined;
  return candidate && available.has(candidate) ? candidate : undefined;
}

function shouldRecover(value: string) {
  const text = normalizeMessengerText(value);
  const wordCount = text ? text.split(" ").length : 0;
  return (
    wordCount <= 6 ||
    matches(text, [
      /\bsao hoi gi cung khong biet\b/u,
      /\btra loi gi vay\b/u,
      /\bkiem tra lai( di)?\b/u,
      /\bcau tra loi (sai|chua dung)\b/u,
      /\bua\b/u,
    ])
  );
}

function matches(value: string, patterns: readonly RegExp[]) {
  return patterns.some((pattern) => pattern.test(value));
}

function high(intent: MessengerIntent, source: MessengerIntentSource) {
  return { intent, source, confidence: "HIGH" as const };
}

function general() {
  return {
    intent: "GENERAL" as const,
    source: "MODEL" as const,
    confidence: "LOW" as const,
  };
}
