import { ConfigService } from "@nestjs/config";

export const DEFAULT_OPENAI_MODEL = "gpt-5.6-luna";
export const DEFAULT_OPENAI_REASONING_EFFORT = "none";
export const DEFAULT_OPENAI_MAX_OUTPUT_TOKENS = 300;
export const DEFAULT_OPENAI_TIMEOUT_MS = 8_000;
export const DEFAULT_MESSENGER_AI_MAX_INPUT_CHARS = 4_000;
export const DEFAULT_MESSENGER_AI_MAX_OUTPUT_CHARS = 2_000;
export const DEFAULT_MESSENGER_AI_MAX_TOOL_ROUNDS = 4;
export const DEFAULT_MESSENGER_AI_MAX_TOOL_CALLS = 6;
export const DEFAULT_MESSENGER_AI_TOOL_TIMEOUT_MS = 3_000;
export const DEFAULT_MESSENGER_AI_TOTAL_TIMEOUT_MS = 20_000;
export const DEFAULT_AI_TOOL_MAX_SEARCH_RESULTS = 5;
export const DEFAULT_AI_TOOL_MAX_RESULT_CHARS = 6_000;
export const DEFAULT_MESSENGER_AI_FALLBACK_MESSAGE =
  "Hiện tại trợ lý tự động đang tạm thời không phản hồi được. Bạn vui lòng thử lại sau hoặc chờ nhân viên hỗ trợ.";

export type AiReasoningEffort =
  | "none"
  | "low"
  | "medium"
  | "high"
  | "xhigh"
  | "max";

export type AiConfig = {
  enabled: boolean;
  apiKey?: string;
  model: string;
  reasoningEffort: AiReasoningEffort;
  maxOutputTokens: number;
  timeoutMs: number;
  maxInputChars: number;
  maxOutputChars: number;
  toolsEnabled: boolean;
  maxToolRounds: number;
  maxToolCalls: number;
  toolTimeoutMs: number;
  totalTimeoutMs: number;
  maxSearchResults: number;
  maxToolResultChars: number;
  fallbackMessage: string;
};

export function getAiConfig(config: ConfigService): AiConfig {
  return {
    enabled: booleanValue(config.get<string>("MESSENGER_AI_ENABLED")),
    apiKey: clean(config.get<string>("OPENAI_API_KEY")),
    model: clean(config.get<string>("OPENAI_MODEL")) ?? DEFAULT_OPENAI_MODEL,
    reasoningEffort: reasoningEffort(
      config.get<string>("OPENAI_REASONING_EFFORT"),
    ),
    maxOutputTokens: integerValue(
      config.get<string>("OPENAI_MAX_OUTPUT_TOKENS"),
      DEFAULT_OPENAI_MAX_OUTPUT_TOKENS,
      1,
      128_000,
    ),
    timeoutMs: integerValue(
      config.get<string>("OPENAI_TIMEOUT_MS"),
      DEFAULT_OPENAI_TIMEOUT_MS,
      100,
      60_000,
    ),
    maxInputChars: integerValue(
      config.get<string>("MESSENGER_AI_MAX_INPUT_CHARS"),
      DEFAULT_MESSENGER_AI_MAX_INPUT_CHARS,
      1,
      20_000,
    ),
    maxOutputChars: integerValue(
      config.get<string>("MESSENGER_AI_MAX_OUTPUT_CHARS"),
      DEFAULT_MESSENGER_AI_MAX_OUTPUT_CHARS,
      1,
      10_000,
    ),
    toolsEnabled: booleanValue(
      config.get<string>("MESSENGER_AI_TOOLS_ENABLED"),
    ),
    maxToolRounds: integerValue(
      config.get<string>("MESSENGER_AI_MAX_TOOL_ROUNDS"),
      DEFAULT_MESSENGER_AI_MAX_TOOL_ROUNDS,
      1,
      8,
    ),
    maxToolCalls: integerValue(
      config.get<string>("MESSENGER_AI_MAX_TOOL_CALLS"),
      DEFAULT_MESSENGER_AI_MAX_TOOL_CALLS,
      1,
      12,
    ),
    toolTimeoutMs: integerValue(
      config.get<string>("MESSENGER_AI_TOOL_TIMEOUT_MS"),
      DEFAULT_MESSENGER_AI_TOOL_TIMEOUT_MS,
      100,
      10_000,
    ),
    totalTimeoutMs: integerValue(
      config.get<string>("MESSENGER_AI_TOTAL_TIMEOUT_MS"),
      DEFAULT_MESSENGER_AI_TOTAL_TIMEOUT_MS,
      1_000,
      60_000,
    ),
    maxSearchResults: integerValue(
      config.get<string>("AI_TOOL_MAX_SEARCH_RESULTS"),
      DEFAULT_AI_TOOL_MAX_SEARCH_RESULTS,
      1,
      10,
    ),
    maxToolResultChars: integerValue(
      config.get<string>("AI_TOOL_MAX_RESULT_CHARS"),
      DEFAULT_AI_TOOL_MAX_RESULT_CHARS,
      500,
      12_000,
    ),
    fallbackMessage:
      clean(config.get<string>("MESSENGER_AI_FALLBACK_MESSAGE")) ??
      DEFAULT_MESSENGER_AI_FALLBACK_MESSAGE,
  };
}

function reasoningEffort(value?: string): AiReasoningEffort {
  switch (clean(value)?.toLowerCase()) {
    case "low":
      return "low";
    case "medium":
      return "medium";
    case "high":
      return "high";
    case "xhigh":
      return "xhigh";
    case "max":
      return "max";
    case "none":
    default:
      return DEFAULT_OPENAI_REASONING_EFFORT;
  }
}

function integerValue(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : fallback;
}

function booleanValue(value?: string) {
  return clean(value)?.toLowerCase() === "true";
}

function clean(value?: string) {
  const normalized = value?.trim();
  return normalized || undefined;
}
