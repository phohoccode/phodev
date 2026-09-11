import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AuthenticationError,
  APIConnectionError,
  APIConnectionTimeoutError,
  RateLimitError,
} from "openai";
import { getAiConfig, type AiConfig } from "./ai.config";
import {
  AI_RESPONSES_CLIENT,
  type AiFailureReason,
  type AiMessengerRequest,
  type AiMessengerResult,
  type AiResponsesClient,
  type AiSdkResponse,
  type AiUsage,
} from "./ai.types";
import {
  MESSENGER_SYSTEM_PROMPT,
  MESSENGER_SYSTEM_PROMPT_VERSION,
} from "./prompts/messenger-system.prompt";

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_RESPONSES_CLIENT)
    private readonly client: AiResponsesClient | null,
  ) {}

  async generateMessengerReply(
    request: AiMessengerRequest,
  ): Promise<AiMessengerResult> {
    const config = getAiConfig(this.configService);
    if (!config.enabled) return this.failure("disabled", config);

    if (!config.apiKey || !this.client) {
      return this.failure("configuration", config, 0, true);
    }

    const text = request.text.trim();
    if (!text || codePointLength(text) > config.maxInputChars) {
      return this.failure("input_too_long", config);
    }

    const startedAt = Date.now();
    try {
      const response = await this.client.responses.create(
        {
          model: config.model,
          instructions: MESSENGER_SYSTEM_PROMPT,
          input: text,
          reasoning: { effort: config.reasoningEffort },
          max_output_tokens: config.maxOutputTokens,
          store: false,
        },
        {
          timeout: config.timeoutMs,
          maxRetries: 0,
        },
      );

      const output = this.outputText(response, config.maxOutputChars);
      if (!output) {
        return this.failure("empty_response", config, Date.now() - startedAt);
      }

      const usage = this.usage(response);
      this.logger.log(
        JSON.stringify({
          event: "messenger_ai_completed",
          model: config.model,
          promptVersion: MESSENGER_SYSTEM_PROMPT_VERSION,
          durationMs: Date.now() - startedAt,
          ...(usage ?? {}),
        }),
      );

      return {
        ok: true,
        text: output,
        model: config.model,
        ...(usage ? { usage } : {}),
      };
    } catch (error) {
      return this.failure(
        this.failureReason(error),
        config,
        Date.now() - startedAt,
        true,
      );
    }
  }

  private outputText(response: AiSdkResponse, maximumCharacters: number) {
    if (typeof response.output_text !== "string") return undefined;
    const normalized = response.output_text.trim();
    if (!normalized) return undefined;
    return truncateCodePoints(normalized, maximumCharacters);
  }

  private usage(response: AiSdkResponse): AiUsage | undefined {
    const inputTokens = tokenCount(response.usage?.input_tokens);
    const outputTokens = tokenCount(response.usage?.output_tokens);
    const totalTokens = tokenCount(response.usage?.total_tokens);

    if (
      inputTokens === undefined ||
      outputTokens === undefined ||
      totalTokens === undefined
    ) {
      return undefined;
    }

    return { inputTokens, outputTokens, totalTokens };
  }

  private failureReason(error: unknown): AiFailureReason {
    if (
      error instanceof APIConnectionTimeoutError ||
      errorName(error).toLowerCase().includes("timeout")
    ) {
      return "timeout";
    }
    if (error instanceof RateLimitError || errorStatus(error) === 429) {
      return "rate_limit";
    }
    if (error instanceof AuthenticationError || errorStatus(error) === 401) {
      return "authentication";
    }
    const status = errorStatus(error);
    if (status !== undefined && status >= 500) return "server_error";
    if (error instanceof APIConnectionError) return "connection";
    return "unexpected";
  }

  private failure(
    reason: AiFailureReason,
    config: AiConfig,
    durationMs = 0,
    log = false,
  ): AiMessengerResult {
    if (log) {
      this.logger.error(
        JSON.stringify({
          event: "messenger_ai_failed",
          model: config.model,
          promptVersion: MESSENGER_SYSTEM_PROMPT_VERSION,
          durationMs,
          reason,
        }),
      );
    }

    return {
      ok: false,
      reason,
      fallbackText: truncateCodePoints(
        config.fallbackMessage,
        config.maxOutputChars,
      ),
    };
  }
}

function codePointLength(value: string) {
  return Array.from(value).length;
}

function truncateCodePoints(value: string, maximum: number) {
  const characters = Array.from(value);
  if (characters.length <= maximum) return value;
  if (maximum === 1) return "…";
  return `${characters.slice(0, maximum - 1).join("")}…`;
}

function tokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function errorStatus(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
}

function errorName(error: unknown) {
  return error instanceof Error ? error.name : "";
}
