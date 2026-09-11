import type OpenAI from "openai";

export const AI_TOOL_NAMES = [
  "search_products",
  "get_product",
  "check_stock",
  "get_warranty_policy",
  "get_refund_policy",
  "search_knowledge",
  "request_account_link",
  "get_my_orders",
  "get_order_status",
  "get_payment_status",
  "get_refund_status",
  "request_human_support",
] as const;

export type AiToolName = (typeof AI_TOOL_NAMES)[number];
export type AiToolErrorCode =
  | "UNKNOWN_TOOL"
  | "INVALID_ARGUMENT"
  | "NOT_FOUND"
  | "UNAVAILABLE"
  | "TIMEOUT"
  | "RESULT_TOO_LARGE"
  | "INTERNAL_ERROR";

export type AiToolResult =
  | { ok: true; data: unknown }
  | {
      ok: false;
      error: { code: AiToolErrorCode; message: string };
    };

export interface AiTool {
  readonly name: AiToolName;
  readonly definition: OpenAI.Responses.FunctionTool;
  readonly scope?: "PUBLIC" | "UNLINKED" | "PRIVATE" | "HANDOFF";
  execute(input: unknown, context?: AiToolContext): Promise<AiToolResult>;
}

export type AiToolContext = {
  conversationId: string;
  linkedUserId?: string;
  linked: boolean;
  canRequestAccountLink?: boolean;
};

export type AiToolCall = Pick<
  OpenAI.Responses.ResponseFunctionToolCall,
  "call_id" | "name" | "arguments"
>;

export type AiToolExecution = {
  result: AiToolResult;
  output: string;
};

export function toolError(
  code: AiToolErrorCode,
  message: string,
): AiToolResult {
  return { ok: false, error: { code, message } };
}
