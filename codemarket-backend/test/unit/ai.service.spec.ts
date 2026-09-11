import { ConfigService } from "@nestjs/config";
import { Logger } from "@nestjs/common";
import { AiService } from "../../src/ai/ai.service";
import type { AiResponsesClient, AiSdkResponse } from "../../src/ai/ai.types";
import { MESSENGER_SYSTEM_PROMPT } from "../../src/ai/prompts/messenger-system.prompt";

function config(overrides: Record<string, string> = {}) {
  return new ConfigService({
    OPENAI_API_KEY: "test-openai-key",
    OPENAI_MODEL: "gpt-5.6-luna",
    OPENAI_REASONING_EFFORT: "none",
    OPENAI_MAX_OUTPUT_TOKENS: "300",
    OPENAI_TIMEOUT_MS: "8000",
    MESSENGER_AI_ENABLED: "true",
    MESSENGER_AI_MAX_INPUT_CHARS: "4000",
    MESSENGER_AI_MAX_OUTPUT_CHARS: "2000",
    ...overrides,
  });
}

function responsesClient() {
  const create = jest.fn<
    Promise<AiSdkResponse>,
    Parameters<AiResponsesClient["responses"]["create"]>
  >();
  const client: AiResponsesClient = { responses: { create } };
  return { client, create };
}

describe("AiService", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("does not call OpenAI when AI is disabled", async () => {
    const { client, create } = responsesClient();
    const service = new AiService(
      config({ MESSENGER_AI_ENABLED: "false" }),
      client,
    );

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({
      ok: false,
      reason: "disabled",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("uses the configured Luna model, reasoning, output limit, and timeout", async () => {
    const { client, create } = responsesClient();
    create.mockResolvedValue({ output_text: "Xin chào bạn!" });
    const service = new AiService(config(), client);

    await service.generateMessengerReply({ text: "Xin chào" });

    expect(create).toHaveBeenCalledWith(
      {
        model: "gpt-5.6-luna",
        instructions: MESSENGER_SYSTEM_PROMPT,
        input: "Xin chào",
        reasoning: { effort: "none" },
        max_output_tokens: 300,
        store: false,
      },
      { timeout: 8000, maxRetries: 0 },
    );
  });

  it("extracts and trims a successful text response", async () => {
    const { client, create } = responsesClient();
    create.mockResolvedValue({ output_text: "  Mình có thể hỗ trợ bạn.  " });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Cần hỗ trợ" }),
    ).resolves.toMatchObject({
      ok: true,
      text: "Mình có thể hỗ trợ bạn.",
      model: "gpt-5.6-luna",
    });
  });

  it("returns fallback metadata for an empty response", async () => {
    const { client, create } = responsesClient();
    create.mockResolvedValue({ output_text: "   " });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "empty_response" });
  });

  it("categorizes a timeout without exposing the SDK error", async () => {
    const { client, create } = responsesClient();
    const timeout = new Error("request contained sensitive detail");
    timeout.name = "APIConnectionTimeoutError";
    create.mockRejectedValue(timeout);
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "timeout" });
  });

  it("categorizes rate limiting", async () => {
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 429, message: "provider detail" });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "rate_limit" });
  });

  it("categorizes OpenAI server errors", async () => {
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 503, message: "provider detail" });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "server_error" });
  });

  it("categorizes authentication errors", async () => {
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 401, message: "invalid key detail" });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "authentication" });
  });

  it("falls back safely when the enabled service has no API client", async () => {
    const service = new AiService(config({ OPENAI_API_KEY: "" }), null);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "configuration" });
  });

  it("never writes the API key or raw SDK error to logs", async () => {
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const { client, create } = responsesClient();
    create.mockRejectedValue(
      new Error("provider rejected test-openai-key with private payload"),
    );
    const service = new AiService(config(), client);

    await service.generateMessengerReply({ text: "private customer text" });

    const logs = JSON.stringify(errorSpy.mock.calls);
    expect(logs).not.toContain("test-openai-key");
    expect(logs).not.toContain("private customer text");
    expect(logs).not.toContain("private payload");
  });

  it("rejects oversized input without calling OpenAI", async () => {
    const { client, create } = responsesClient();
    const service = new AiService(
      config({ MESSENGER_AI_MAX_INPUT_CHARS: "3" }),
      client,
    );

    await expect(
      service.generateMessengerReply({ text: "1234" }),
    ).resolves.toMatchObject({ ok: false, reason: "input_too_long" });
    expect(create).not.toHaveBeenCalled();
  });

  it("truncates output by Unicode code points", async () => {
    const { client, create } = responsesClient();
    create.mockResolvedValue({ output_text: "😀😀😀" });
    const service = new AiService(
      config({ MESSENGER_AI_MAX_OUTPUT_CHARS: "2" }),
      client,
    );

    await expect(
      service.generateMessengerReply({ text: "emoji" }),
    ).resolves.toMatchObject({ ok: true, text: "😀…" });
  });

  it("captures token usage in the typed result and structured log", async () => {
    const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation();
    const { client, create } = responsesClient();
    create.mockResolvedValue({
      output_text: "Xin chào",
      usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
    });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({
      ok: true,
      usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
    });
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('"totalTokens":20'),
    );
  });

  it("returns a configured generic fallback without mentioning OpenAI", async () => {
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 429 });
    const service = new AiService(
      config({ MESSENGER_AI_FALLBACK_MESSAGE: "Vui lòng thử lại sau." }),
      client,
    );

    const result = await service.generateMessengerReply({ text: "Xin chào" });

    expect(result).toEqual({
      ok: false,
      reason: "rate_limit",
      fallbackText: "Vui lòng thử lại sau.",
    });
  });
});
