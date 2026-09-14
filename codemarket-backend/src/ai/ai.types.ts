import type OpenAI from "openai";
import type { MessengerIntent } from "./messenger-intent";

export type AiMessengerRequest = {
  text: string;
  trustedIntent?: MessengerIntent;
  conversation?: {
    summary?: string;
    recentMessages: Array<{
      role: "user" | "assistant";
      content: string;
    }>;
  };
  toolContext?: {
    conversationId: string;
    linkedUserId?: string;
    linked: boolean;
    canRequestAccountLink?: boolean;
  };
};

export type AiMessengerSummaryRequest = {
  previousSummary?: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
};

export type AiUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export type AiFailureReason =
  | "disabled"
  | "configuration"
  | "input_too_long"
  | "timeout"
  | "rate_limit"
  | "authentication"
  | "server_error"
  | "connection"
  | "tool_round_limit"
  | "tool_call_limit"
  | "overall_timeout"
  | "empty_response"
  | "unexpected";

export type AiMessengerResult =
  | {
      ok: true;
      text: string;
      model: string;
      usage?: AiUsage;
      requestedActions?: Array<
        "REQUEST_ACCOUNT_LINK" | "REQUEST_HUMAN_SUPPORT"
      >;
    }
  | {
      ok: false;
      reason: AiFailureReason;
      fallbackText: string;
    };

export type AiSdkResponse = {
  output_text?: unknown;
  output?: OpenAI.Responses.ResponseOutputItem[];
  usage?: {
    input_tokens?: unknown;
    output_tokens?: unknown;
    total_tokens?: unknown;
  } | null;
};

export interface AiResponsesClient {
  responses: {
    create(
      body: OpenAI.Responses.ResponseCreateParamsNonStreaming,
      options?: OpenAI.RequestOptions,
    ): Promise<AiSdkResponse>;
  };
}

export const AI_RESPONSES_CLIENT = Symbol("AI_RESPONSES_CLIENT");
