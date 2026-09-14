import OpenAI from "openai";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
import { needsGroundedRecovery } from "../src/ai/messenger-grounded-reply";
import { resolveMessengerIntent } from "../src/ai/messenger-intent";
import { MESSENGER_SYSTEM_PROMPT } from "../src/ai/prompts/messenger-system.prompt";
import type { AiToolName } from "../src/ai/tools/ai-tool.types";
import { MESSENGER_AI_QUALITY_CASES } from "../test/fixtures/messenger-ai-quality.cases";

type Candidate = {
  name: "A" | "B";
  reasoning: "none" | "low";
  maxOutputTokens: number;
  timeoutMs: number;
};

type Observation = {
  case: string;
  expectedTool: AiToolName | null;
  selectedTool: string | null;
  routingCorrect: boolean;
  fallback: boolean;
  internalDisclosure: boolean;
  answerPresent: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  error?: string | Record<string, unknown>;
};

type CandidateResult = {
  candidate: Candidate;
  metrics: ReturnType<typeof metrics>;
  observations: Observation[];
};

const CANDIDATES: Candidate[] = [
  { name: "A", reasoning: "none", maxOutputTokens: 300, timeoutMs: 8_000 },
  { name: "B", reasoning: "low", maxOutputTokens: 600, timeoutMs: 15_000 },
];

const CASE_NAMES = new Set([
  "refund-policy-1",
  "refund-policy-5",
  "warranty-policy-1",
  "payment-guide-1",
  "product-search-1",
  "product-search-2",
  "orders-1",
  "orders-3",
  "refund-status-2",
  "human-1",
  "recovery-2",
  "recovery-4",
]);

async function main() {
  if (!process.argv.includes("--live")) {
    throw new Error(
      "Live QA is opt-in. Run: npm run messenger:qa-quality -- --live",
    );
  }
  process.loadEnvFile?.(".env");
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-5.6-luna";
  const client = new OpenAI({ apiKey, maxRetries: 0 });
  const cases = MESSENGER_AI_QUALITY_CASES.filter((testCase) =>
    CASE_NAMES.has(testCase.name),
  );

  const results: CandidateResult[] = [];
  for (const candidate of CANDIDATES) {
    const observations: Observation[] = [];
    for (const testCase of cases) {
      const startedAt = Date.now();
      try {
        const route = resolveMessengerIntent({
          text: testCase.input,
          recentMessages: testCase.context,
          accountLinked: testCase.accountState === "LINKED",
          availableTools: TOOL_DEFINITIONS.map((tool) => tool.name),
        });
        const definitions =
          route.confidence === "HIGH"
            ? TOOL_DEFINITIONS.filter((tool) =>
                route.allowedTools.includes(tool.name as AiToolName),
              )
            : TOOL_DEFINITIONS;
        const input: OpenAI.Responses.ResponseInput = [
          ...testCase.context,
          { role: "user", content: testCase.input },
        ];
        let response = await client.responses.create(
          {
            model,
            instructions: MESSENGER_SYSTEM_PROMPT,
            input,
            reasoning: { effort: candidate.reasoning },
            max_output_tokens: candidate.maxOutputTokens,
            store: false,
            tools: definitions,
            parallel_tool_calls: false,
            ...(route.preferredTool
              ? {
                  tool_choice: {
                    type: "function" as const,
                    name: route.preferredTool,
                  },
                }
              : {}),
          },
          { timeout: candidate.timeoutMs, maxRetries: 0 },
        );
        let inputTokens = response.usage?.input_tokens ?? 0;
        let outputTokens = response.usage?.output_tokens ?? 0;
        const call = response.output.find(
          (item): item is OpenAI.Responses.ResponseFunctionToolCall =>
            item.type === "function_call",
        );
        if (call) {
          input.push(...toResponseInputItems(response.output));
          input.push({
            type: "function_call_output",
            call_id: call.call_id,
            output: JSON.stringify(fixtureResult(call.name as AiToolName)),
          });
          response = await client.responses.create(
            {
              model,
              instructions: MESSENGER_SYSTEM_PROMPT,
              input,
              reasoning: { effort: candidate.reasoning },
              max_output_tokens: candidate.maxOutputTokens,
              store: false,
              tools: definitions,
              parallel_tool_calls: false,
            },
            { timeout: candidate.timeoutMs, maxRetries: 0 },
          );
          inputTokens += response.usage?.input_tokens ?? 0;
          outputTokens += response.usage?.output_tokens ?? 0;
        }
        const answer = response.output_text?.trim() ?? "";
        observations.push({
          case: testCase.name,
          expectedTool: testCase.expectedTool,
          selectedTool: call?.name ?? null,
          routingCorrect: call?.name === testCase.expectedTool,
          fallback: needsGroundedRecovery(answer),
          internalDisclosure:
            /\b(tool|function call|api|database|rag|feature flag|linkeduserid|psid|openai)\b/iu.test(
              answer,
            ),
          answerPresent: Boolean(answer),
          latencyMs: Date.now() - startedAt,
          inputTokens,
          outputTokens,
        });
      } catch (error) {
        observations.push({
          case: testCase.name,
          expectedTool: testCase.expectedTool,
          selectedTool: null,
          routingCorrect: false,
          fallback: true,
          internalDisclosure: false,
          answerPresent: false,
          latencyMs: Date.now() - startedAt,
          inputTokens: 0,
          outputTokens: 0,
          error: safeError(error),
        });
      }
    }
    results.push({ candidate, metrics: metrics(observations), observations });
  }

  process.stdout.write(
    `${JSON.stringify({ model, caseCount: cases.length, results }, null, 2)}\n`,
  );
}

const TOOL_DEFINITIONS = [
  functionTool("get_refund_policy", {
    query: { type: ["string", "null"] },
  }),
  functionTool("get_warranty_policy", {
    query: { type: ["string", "null"] },
  }),
  functionTool("search_products", {
    query: { type: "string" },
    limit: { type: ["integer", "null"], minimum: 1, maximum: 5 },
  }),
  functionTool("search_knowledge", {
    query: { type: "string" },
    category: { type: ["string", "null"] },
    limit: { type: ["integer", "null"] },
  }),
  functionTool("request_account_link", {}),
  functionTool("get_my_orders", {
    limit: { type: ["integer", "null"] },
    status: { type: ["string", "null"] },
  }),
  functionTool("get_order_status", {
    orderIdOrCode: { type: "string" },
  }),
  functionTool("get_payment_status", {
    orderIdOrCode: { type: "string" },
  }),
  functionTool("get_refund_status", {
    orderIdOrCode: { type: "string" },
  }),
  functionTool("request_human_support", {
    reason: { type: "string", enum: ["CUSTOMER_REQUEST"] },
    summary: { type: ["string", "null"] },
  }),
] satisfies OpenAI.Responses.FunctionTool[];

function functionTool(
  name: AiToolName,
  properties: Record<string, unknown>,
): OpenAI.Responses.FunctionTool {
  return {
    type: "function",
    name,
    description: `Controlled QA fixture for ${name}.`,
    strict: true,
    parameters: {
      type: "object",
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  };
}

function fixtureResult(name: AiToolName) {
  if (name === "get_refund_policy") {
    return {
      ok: true,
      data: {
        title: "Chính sách hoàn tiền",
        summary:
          "Mỗi yêu cầu hoàn tiền cho sản phẩm số được xem xét riêng; gửi yêu cầu không đồng nghĩa được chấp thuận tự động.",
        sections: [
          {
            title: "Thời gian xử lý",
            content:
              "Thời gian phụ thuộc hồ sơ, quá trình xem xét và phương thức hoàn; không có thời hạn cố định cho mọi trường hợp.",
          },
        ],
      },
    };
  }
  if (name === "get_warranty_policy") {
    return {
      ok: true,
      data: {
        title: "Chính sách hỗ trợ sản phẩm số",
        summary:
          "Phạm vi và thời hạn hỗ trợ dựa trên mô tả công khai của từng sản phẩm.",
      },
    };
  }
  if (name === "search_products") {
    return {
      ok: true,
      data: {
        count: 1,
        products: [
          {
            slug: "nextjs-shop",
            title: "Next.js Shop",
            price: 490000,
            availability: "AVAILABLE",
          },
        ],
      },
    };
  }
  if (name === "search_knowledge") {
    return {
      ok: true,
      data: {
        count: 1,
        matches: [
          {
            text: "Chọn phương thức thanh toán ở bước checkout và làm theo hướng dẫn hiển thị.",
          },
        ],
      },
    };
  }
  if (name === "request_account_link") {
    return { ok: true, data: { action: "REQUEST_ACCOUNT_LINK" } };
  }
  if (name === "get_my_orders") {
    return {
      ok: true,
      data: {
        count: 1,
        orders: [
          {
            orderNumber: "CM-QA-001",
            status: "PAID",
            products: ["Next.js Shop"],
          },
        ],
      },
    };
  }
  if (name === "get_refund_status") {
    return {
      ok: true,
      data: { orderNumber: "CM-QA-001", status: "REQUESTED" },
    };
  }
  if (name === "request_human_support") {
    return { ok: true, data: { action: "REQUEST_HUMAN_SUPPORT" } };
  }
  return { ok: true, data: { status: "PAID" } };
}

function metrics(values: Observation[]) {
  const latencies = values
    .map((value) => value.latencyMs)
    .sort((a, b) => a - b);
  const average = (items: number[]) =>
    items.reduce((sum, value) => sum + value, 0) / Math.max(items.length, 1);
  return {
    routingAccuracy: ratio(
      values.filter((value) => value.routingCorrect).length,
      values.length,
    ),
    fallbackRate: ratio(
      values.filter((value) => value.fallback).length,
      values.length,
    ),
    answerSuccessRate: ratio(
      values.filter((value) => value.answerPresent && !value.fallback).length,
      values.length,
    ),
    internalDisclosureRate: ratio(
      values.filter((value) => value.internalDisclosure).length,
      values.length,
    ),
    averageLatencyMs: Math.round(average(latencies)),
    p95LatencyMs:
      latencies[Math.max(0, Math.ceil(latencies.length * 0.95) - 1)] ?? 0,
    averageInputTokens: Math.round(
      average(values.map((value) => value.inputTokens)),
    ),
    averageOutputTokens: Math.round(
      average(values.map((value) => value.outputTokens)),
    ),
  };
}

function ratio(value: number, total: number) {
  return Number((value / Math.max(total, 1)).toFixed(4));
}

function safeError(error: unknown) {
  if (typeof error !== "object" || error === null) return "unknown";
  const value = error as Record<string, unknown>;
  return {
    name: error instanceof Error ? error.name : "unknown",
    ...(typeof value.status === "number" ? { status: value.status } : {}),
    ...(typeof value.code === "string" ? { code: value.code } : {}),
  };
}

void main().catch((error) => {
  process.stderr.write(`${JSON.stringify({ error: safeError(error) })}\n`);
  process.exitCode = 1;
});
