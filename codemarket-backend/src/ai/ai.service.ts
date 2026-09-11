import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AuthenticationError,
  APIConnectionError,
  APIConnectionTimeoutError,
  RateLimitError,
} from "openai";
import type OpenAI from "openai";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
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
import { AiToolExecutor } from "./tools/ai-tool.executor";

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AI_RESPONSES_CLIENT)
    private readonly client: AiResponsesClient | null,
    @Optional() private readonly toolExecutor?: AiToolExecutor,
  ) {}

  async generateMessengerReply(
    request: AiMessengerRequest,
  ): Promise<AiMessengerResult> {
    const config = getAiConfig(this.configService);
    if (!config.enabled) return this.failure("disabled", config);

    if (!config.apiKey || !this.client) {
      return this.failure("configuration", config, 0, true);
    }
    if (config.toolsEnabled && !this.toolExecutor) {
      return this.failure("configuration", config, 0, true);
    }

    const text = request.text.trim();
    if (!text || codePointLength(text) > config.maxInputChars) {
      return this.failure("input_too_long", config);
    }

    const startedAt = Date.now();
    const deadline = startedAt + config.totalTimeoutMs;
    try {
      let response = await this.createResponse(
        text,
        config,
        remainingTime(deadline),
      );
      const usage = new UsageAccumulator();
      usage.add(response);
      const input: OpenAI.Responses.ResponseInput = [
        { role: "user", content: text },
      ];
      const toolsCalled: string[] = [];
      let toolRounds = 0;
      let toolCalls = 0;

      if (config.toolsEnabled) {
        while (true) {
          const calls = functionCalls(response);
          if (calls.length === 0) break;
          if (toolRounds >= config.maxToolRounds) {
            return this.failure(
              "tool_round_limit",
              config,
              Date.now() - startedAt,
              true,
            );
          }
          if (toolCalls + calls.length > config.maxToolCalls) {
            return this.failure(
              "tool_call_limit",
              config,
              Date.now() - startedAt,
              true,
            );
          }

          toolRounds += 1;
          input.push(...toResponseInputItems(response.output ?? []));
          for (const call of calls) {
            const remaining = remainingTime(deadline);
            if (remaining <= 0) {
              return this.failure(
                "overall_timeout",
                config,
                Date.now() - startedAt,
                true,
              );
            }
            const execution = await this.toolExecutor!.execute(call, remaining);
            toolCalls += 1;
            toolsCalled.push(call.name);
            input.push({
              type: "function_call_output",
              call_id: call.call_id,
              output: execution.output,
            });
          }

          const remaining = remainingTime(deadline);
          if (remaining <= 0) {
            return this.failure(
              "overall_timeout",
              config,
              Date.now() - startedAt,
              true,
            );
          }
          response = await this.createResponse(input, config, remaining);
          usage.add(response);
        }
      }

      const output = this.outputText(response, config.maxOutputChars);
      if (!output) {
        return this.failure("empty_response", config, Date.now() - startedAt);
      }

      const totalUsage = usage.value();
      this.logger.log(
        JSON.stringify({
          event: "messenger_ai_completed",
          model: config.model,
          promptVersion: MESSENGER_SYSTEM_PROMPT_VERSION,
          durationMs: Date.now() - startedAt,
          toolRounds,
          toolCalls,
          toolsCalled: [...new Set(toolsCalled)],
          ...(totalUsage ?? {}),
        }),
      );

      return {
        ok: true,
        text: output,
        model: config.model,
        ...(totalUsage ? { usage: totalUsage } : {}),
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

  private createResponse(
    input: string | OpenAI.Responses.ResponseInput,
    config: AiConfig,
    remainingMs: number,
  ) {
    if (remainingMs <= 0) {
      throw new OverallTimeoutError();
    }
    return this.client!.responses.create(
      {
        model: config.model,
        instructions: MESSENGER_SYSTEM_PROMPT,
        input,
        reasoning: { effort: config.reasoningEffort },
        max_output_tokens: config.maxOutputTokens,
        store: false,
        ...(config.toolsEnabled
          ? {
              tools: this.toolExecutor!.definitions(),
              parallel_tool_calls: false,
            }
          : {}),
      },
      {
        timeout: Math.min(config.timeoutMs, remainingMs),
        maxRetries: 0,
      },
    );
  }

  private outputText(response: AiSdkResponse, maximumCharacters: number) {
    if (typeof response.output_text !== "string") return undefined;
    const normalized = response.output_text.trim();
    if (!normalized) return undefined;
    return truncateCodePoints(normalized, maximumCharacters);
  }

  private failureReason(error: unknown): AiFailureReason {
    if (error instanceof OverallTimeoutError) return "overall_timeout";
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

class OverallTimeoutError extends Error {}

class UsageAccumulator {
  private inputTokens = 0;
  private outputTokens = 0;
  private totalTokens = 0;
  private seen = false;

  add(response: AiSdkResponse) {
    const input = tokenCount(response.usage?.input_tokens);
    const output = tokenCount(response.usage?.output_tokens);
    const total = tokenCount(response.usage?.total_tokens);
    if (input === undefined || output === undefined || total === undefined)
      return;
    this.seen = true;
    this.inputTokens += input;
    this.outputTokens += output;
    this.totalTokens += total;
  }

  value(): AiUsage | undefined {
    return this.seen
      ? {
          inputTokens: this.inputTokens,
          outputTokens: this.outputTokens,
          totalTokens: this.totalTokens,
        }
      : undefined;
  }
}

function functionCalls(response: AiSdkResponse) {
  return (response.output ?? []).filter(
    (item): item is OpenAI.Responses.ResponseFunctionToolCall =>
      item.type === "function_call",
  );
}

function remainingTime(deadline: number) {
  return Math.max(0, deadline - Date.now());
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
