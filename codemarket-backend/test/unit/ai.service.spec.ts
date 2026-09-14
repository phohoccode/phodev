import { ConfigService } from "@nestjs/config";
import { Logger } from "@nestjs/common";
import { AiService } from "../../src/ai/ai.service";
import type { AiResponsesClient, AiSdkResponse } from "../../src/ai/ai.types";
import {
  MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
  MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
  MESSENGER_SYSTEM_PROMPT,
} from "../../src/ai/prompts/messenger-system.prompt";
import type { AiToolExecutor } from "../../src/ai/tools/ai-tool.executor";
import { PublicPolicyService } from "../../src/policies/public-policy.service";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    OPENAI_API_KEY: "test-openai-key",
    OPENAI_MODEL: "gpt-5.6-luna",
    OPENAI_REASONING_EFFORT: "none",
    OPENAI_MAX_OUTPUT_TOKENS: "300",
    OPENAI_TIMEOUT_MS: "8000",
    MESSENGER_AI_ENABLED: "true",
    MESSENGER_AI_MAX_INPUT_CHARS: "4000",
    MESSENGER_AI_MAX_OUTPUT_CHARS: "2000",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function responsesClient() {
  const create = jest.fn<
    Promise<AiSdkResponse>,
    Parameters<AiResponsesClient["responses"]["create"]>
  >();
  const client: AiResponsesClient = { responses: { create } };
  return { client, create };
}

function toolExecutor() {
  const execute = jest.fn().mockResolvedValue({
    result: { ok: true, data: { availability: "AVAILABLE" } },
    output: JSON.stringify({ ok: true, data: { availability: "AVAILABLE" } }),
  });
  const definitions = jest.fn(() => [
    {
      type: "function" as const,
      name: "check_stock",
      strict: true,
      parameters: {
        type: "object",
        properties: { slug: { type: "string" } },
        required: ["slug"],
        additionalProperties: false,
      },
    },
  ]);
  return {
    executor: { execute, definitions } as unknown as AiToolExecutor,
    execute,
    definitions,
  };
}

function toolCall(callId: string, name: string, argumentsJson: string) {
  return {
    type: "function_call" as const,
    call_id: callId,
    name,
    arguments: argumentsJson,
  };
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
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 429, message: "provider detail" });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "rate_limit" });
    expect(JSON.parse(errorSpy.mock.calls[0][0] as string)).toMatchObject({
      reason: "rate_limit",
      providerStatus: 429,
    });
  });

  it("categorizes OpenAI server errors", async () => {
    const { client, create } = responsesClient();
    create.mockRejectedValue({ status: 503, message: "provider detail" });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "server_error" });
  });

  it("logs safe invalid_api_key metadata for authentication errors", async () => {
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const { client, create } = responsesClient();
    create.mockRejectedValue({
      status: 401,
      code: "invalid_api_key",
      type: "invalid_request_error",
      requestID: "req_safe_test",
      message: "invalid key detail containing test-openai-key",
      headers: { Authorization: "Bearer test-openai-key" },
    });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "authentication" });

    const log = errorSpy.mock.calls[0][0] as string;
    expect(JSON.parse(log)).toMatchObject({
      reason: "authentication",
      providerStatus: 401,
      providerCode: "invalid_api_key",
      providerType: "invalid_request_error",
      providerRequestId: "req_safe_test",
    });
    expect(log).not.toContain("test-openai-key");
    expect(log).not.toContain("Authorization");
    expect(log).not.toContain("Bearer");
    expect(log).not.toContain("invalid key detail");
  });

  it("logs token_invalidated without changing authentication classification", async () => {
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const { client, create } = responsesClient();
    create.mockRejectedValue({
      status: 401,
      code: "token_invalidated",
      message: "provider detail",
    });
    const service = new AiService(config(), client);

    await expect(
      service.generateMessengerReply({ text: "authentication check" }),
    ).resolves.toMatchObject({ ok: false, reason: "authentication" });
    expect(JSON.parse(errorSpy.mock.calls[0][0] as string)).toMatchObject({
      reason: "authentication",
      providerStatus: 401,
      providerCode: "token_invalidated",
    });
  });

  it("falls back safely when the enabled service has no API client", async () => {
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const service = new AiService(config({ OPENAI_API_KEY: "" }), null);

    await expect(
      service.generateMessengerReply({ text: "Xin chào" }),
    ).resolves.toMatchObject({ ok: false, reason: "configuration" });
    const log = errorSpy.mock.calls[0][0] as string;
    expect(JSON.parse(log)).toEqual(
      expect.objectContaining({ reason: "configuration" }),
    );
    expect(log).not.toContain("providerStatus");
    expect(log).not.toContain("providerCode");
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

  it("executes a function call and returns its output to Responses", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create
      .mockResolvedValueOnce({
        output: [toolCall("call-1", "check_stock", '{"slug":"starter"}')],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text: "Sản phẩm đang khả dụng.",
      });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({ text: "Gói starter còn hàng không?" }),
    ).resolves.toMatchObject({ ok: true, text: "Sản phẩm đang khả dụng." });

    expect(tools.execute).toHaveBeenCalledWith(
      expect.objectContaining({ name: "check_stock", call_id: "call-1" }),
      expect.any(Number),
    );
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        store: false,
        parallel_tool_calls: false,
        input: expect.arrayContaining([
          expect.objectContaining({ role: "user" }),
          expect.objectContaining({ type: "function_call", call_id: "call-1" }),
          expect.objectContaining({
            type: "function_call_output",
            call_id: "call-1",
          }),
        ]),
      }),
    );
  });

  it("feeds only retrieved knowledge chunks and source metadata into the RAG follow-up", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    const retrieved = {
      ok: true,
      data: {
        queryMatched: true,
        count: 1,
        contextChars: 42,
        documentIds: ["purchase-guide"],
        matches: [
          {
            documentId: "purchase-guide",
            section: "Các bước",
            text: "Đăng nhập trước khi thanh toán.",
            source: "customer-guide:purchase",
          },
        ],
      },
    };
    tools.execute.mockResolvedValue({
      result: retrieved,
      output: JSON.stringify(retrieved),
    });
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "search_knowledge",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    ]);
    create
      .mockResolvedValueOnce({
        output: [
          toolCall(
            "call-rag",
            "search_knowledge",
            '{"query":"cách mua","category":"PURCHASE_GUIDE","limit":null}',
          ),
        ],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text: "Bạn đăng nhập trước khi thanh toán.",
      });
    const service = new AiService(
      config({
        MESSENGER_AI_TOOLS_ENABLED: "true",
        MESSENGER_AI_KNOWLEDGE_ENABLED: "true",
      }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({ text: "Mua hàng thế nào?" }),
    ).resolves.toMatchObject({ ok: true });

    const firstRequest = JSON.stringify(create.mock.calls[0][0]);
    const followUp = JSON.stringify(create.mock.calls[1][0]);
    expect(firstRequest).not.toContain("Đăng nhập trước khi thanh toán");
    expect(followUp).toContain("Đăng nhập trước khi thanh toán");
    expect(followUp).toContain("customer-guide:purchase");
    expect(tools.execute).toHaveBeenCalledWith(
      expect.objectContaining({ name: "search_knowledge" }),
      expect.any(Number),
    );
  });

  it("executes multiple tool calls sequentially", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create
      .mockResolvedValueOnce({
        output: [
          toolCall("call-1", "get_product", '{"slug":"one"}'),
          toolCall("call-2", "check_stock", '{"slug":"one"}'),
        ],
      })
      .mockResolvedValueOnce({ output: [], output_text: "Đã kiểm tra." });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await service.generateMessengerReply({ text: "Kiểm tra sản phẩm" });

    expect(tools.execute.mock.calls.map(([call]) => call.name)).toEqual([
      "get_product",
      "check_stock",
    ]);
    expect(create.mock.calls[0][0]).toEqual(
      expect.objectContaining({ parallel_tool_calls: false }),
    );
  });

  it("stops safely at the configured tool round limit", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create
      .mockResolvedValueOnce({
        output: [toolCall("call-1", "check_stock", '{"slug":"one"}')],
      })
      .mockResolvedValueOnce({
        output: [toolCall("call-2", "check_stock", '{"slug":"two"}')],
      });
    const service = new AiService(
      config({
        MESSENGER_AI_TOOLS_ENABLED: "true",
        MESSENGER_AI_MAX_TOOL_ROUNDS: "1",
      }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({ text: "Kiểm tra" }),
    ).resolves.toMatchObject({ ok: false, reason: "tool_round_limit" });
    expect(tools.execute).toHaveBeenCalledTimes(1);
  });

  it("stops before executing a batch that exceeds the global tool-call limit", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create.mockResolvedValue({
      output: [
        toolCall("call-1", "get_product", '{"slug":"one"}'),
        toolCall("call-2", "check_stock", '{"slug":"one"}'),
      ],
    });
    const service = new AiService(
      config({
        MESSENGER_AI_TOOLS_ENABLED: "true",
        MESSENGER_AI_MAX_TOOL_CALLS: "1",
      }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({ text: "Kiểm tra" }),
    ).resolves.toMatchObject({ ok: false, reason: "tool_call_limit" });
    expect(tools.execute).not.toHaveBeenCalled();
  });

  it("does not expose tool definitions while the Phase 3 flag is disabled", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create.mockResolvedValue({ output_text: "Xin chào" });
    const service = new AiService(config(), client, tools.executor);

    await service.generateMessengerReply({ text: "Xin chào" });

    expect(tools.definitions).not.toHaveBeenCalled();
    expect(create.mock.calls[0][0]).not.toHaveProperty("tools");
  });

  it("turns an unlinked private-order capability disclosure into account linking", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "request_account_link",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    ]);
    create.mockResolvedValue({
      output_text:
        "Hiện tại tôi không có quyền truy cập công cụ tra cứu đơn hàng cá nhân.",
    });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({
        text: "Đơn hàng của tôi đâu?",
        toolContext: {
          conversationId: "conversation-1",
          linked: false,
          canRequestAccountLink: true,
        },
      }),
    ).resolves.toMatchObject({
      ok: true,
      text: MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
      requestedActions: ["REQUEST_ACCOUNT_LINK"],
    });
    expect(tools.execute).toHaveBeenCalledWith(
      expect.objectContaining({ name: "request_account_link" }),
      expect.any(Number),
      expect.objectContaining({ linked: false }),
    );
  });

  it("uses friendly copy when private lookup capabilities are unavailable", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    create.mockResolvedValue({
      output_text: "I don't have access to the private order tool.",
    });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    const result = await service.generateMessengerReply({
      text: "Check my latest order",
      toolContext: {
        conversationId: "conversation-1",
        linked: true,
        linkedUserId: "user-1",
      },
    });

    expect(result).toMatchObject({
      ok: true,
      text: MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
    });
    expect(JSON.stringify(result)).not.toMatch(
      /tool|function|API|database|permission/i,
    );
    expect(tools.execute).not.toHaveBeenCalled();
  });

  it("blocks internal implementation terminology for non-private replies too", async () => {
    const { client, create } = responsesClient();
    create.mockResolvedValue({
      output_text: "The API and database tool are unavailable.",
    });
    const service = new AiService(
      config({
        MESSENGER_AI_FALLBACK_MESSAGE: "Mình chưa xử lý được lúc này.",
      }),
      client,
    );

    await expect(
      service.generateMessengerReply({ text: "Bạn giúp gì được?" }),
    ).resolves.toMatchObject({
      ok: true,
      text: "Mình chưa xử lý được lúc này.",
    });
  });

  it("forces the canonical refund tool and recovers a bad post-tool synthesis", async () => {
    const warning = jest.spyOn(Logger.prototype, "warn").mockImplementation();
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    const policy = new PublicPolicyService().getPolicy(
      "refund",
      "Chính sách hoàn tiền",
    );
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "get_refund_policy",
        strict: true,
        parameters: {
          type: "object",
          properties: { query: { type: ["string", "null"] } },
          required: ["query"],
          additionalProperties: false,
        },
      },
    ]);
    tools.execute.mockResolvedValue({
      result: {
        ok: true,
        data: policy,
      },
      output: JSON.stringify({
        ok: true,
        data: policy,
      }),
    });
    create
      .mockResolvedValueOnce({
        output: [
          toolCall(
            "call-refund",
            "get_refund_policy",
            '{"query":"Chính sách hoàn tiền"}',
          ),
        ],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text:
          "Hiện mình chưa lấy được thông tin, vui lòng liên hệ hỗ trợ.",
      });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    const result = await service.generateMessengerReply({
      text: "Chính sách hoàn tiền",
    });

    expect(create.mock.calls[0][0]).toMatchObject({
      tool_choice: { type: "function", name: "get_refund_policy" },
    });
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.text).toContain(policy.summary);
    expect(result.ok && result.text).not.toContain("chưa lấy được");
    const synthesisLog = warning.mock.calls
      .map(([message]) => String(message))
      .find((message) => message.includes("messenger_ai_synthesis_failed"));
    expect(synthesisLog).toContain('"reason":"GENERIC_OUTPUT"');
    expect(synthesisLog).toContain('"successfulTools":["get_refund_policy"]');
    expect(synthesisLog).not.toContain(policy.summary);
  });

  it("scopes a single product-search intent to search_products across continuation", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    (tools.definitions as jest.Mock).mockReturnValue(
      ["search_products", "get_warranty_policy", "get_refund_policy"].map(
        (name) => ({
          type: "function",
          name,
          strict: true,
          parameters: {
            type: "object",
            properties: {},
            required: [],
            additionalProperties: false,
          },
        }),
      ),
    );
    tools.execute.mockResolvedValue({
      result: { ok: true, data: { count: 0, products: [] } },
      output: JSON.stringify({ ok: true, data: { count: 0, products: [] } }),
    });
    create
      .mockResolvedValueOnce({
        output: [
          toolCall(
            "call-search",
            "search_products",
            '{"query":"Next.js","limit":null}',
          ),
        ],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text: "Chưa có kết quả phù hợp với Next.js.",
      });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await service.generateMessengerReply({ text: "Tìm source Next.js" });

    for (const [body] of create.mock.calls) {
      expect(
        body.tools?.map((tool) => tool.type === "function" && tool.name),
      ).toEqual(["search_products"]);
    }
    expect(tools.execute.mock.calls.map(([call]) => call.name)).toEqual([
      "search_products",
    ]);
  });

  it("uses trusted product-search intent even when message text is ambiguous", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "search_products",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
      {
        type: "function",
        name: "get_refund_policy",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    ]);
    tools.execute.mockResolvedValue({
      result: { ok: true, data: { count: 0, products: [] } },
      output: JSON.stringify({ ok: true, data: { count: 0, products: [] } }),
    });
    create
      .mockResolvedValueOnce({
        output: [
          toolCall(
            "call-search",
            "search_products",
            '{"query":"source","limit":null}',
          ),
        ],
      })
      .mockResolvedValueOnce({ output: [], output_text: "Không có kết quả." });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await service.generateMessengerReply({
      text: "Bắt đầu nhé",
      trustedIntent: "PRODUCT_SEARCH",
    });

    expect(create.mock.calls[0][0]).toMatchObject({
      tool_choice: { type: "function", name: "search_products" },
      tools: [expect.objectContaining({ name: "search_products" })],
    });
  });

  it("falls back from a failed canonical policy source to versioned knowledge", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "get_refund_policy",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
      {
        type: "function",
        name: "search_knowledge",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    ]);
    tools.execute.mockImplementation(async (call) =>
      call.name === "get_refund_policy"
        ? {
            result: {
              ok: false,
              error: { code: "UNAVAILABLE", message: "Tạm thời lỗi." },
            },
            output: JSON.stringify({
              ok: false,
              error: { code: "UNAVAILABLE" },
            }),
          }
        : {
            result: {
              ok: true,
              data: {
                count: 1,
                matches: [
                  {
                    text: "Yêu cầu hoàn tiền được xem xét theo từng trường hợp.",
                  },
                ],
              },
            },
            output: JSON.stringify({
              ok: true,
              data: {
                count: 1,
                matches: [
                  {
                    text: "Yêu cầu hoàn tiền được xem xét theo từng trường hợp.",
                  },
                ],
              },
            }),
          },
    );
    create
      .mockResolvedValueOnce({
        output: [
          toolCall("call-refund", "get_refund_policy", '{"query":"hoàn tiền"}'),
        ],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text: "Yêu cầu hoàn tiền được xem xét theo từng trường hợp.",
      });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await expect(
      service.generateMessengerReply({ text: "Chính sách hoàn tiền" }),
    ).resolves.toMatchObject({ ok: true });
    expect(tools.execute.mock.calls.map(([call]) => call.name)).toEqual([
      "get_refund_policy",
      "search_knowledge",
    ]);
    expect(JSON.stringify(create.mock.calls[1][0])).toContain(
      "Trusted fallback source result",
    );
  });

  it("recovers a complaint by routing the last unresolved refund intent", async () => {
    const { client, create } = responsesClient();
    const tools = toolExecutor();
    (tools.definitions as jest.Mock).mockReturnValue([
      {
        type: "function",
        name: "get_refund_policy",
        strict: true,
        parameters: {
          type: "object",
          properties: {},
          required: [],
          additionalProperties: false,
        },
      },
    ]);
    create
      .mockResolvedValueOnce({
        output: [
          toolCall("call-retry", "get_refund_policy", '{"query":"bao lâu"}'),
        ],
      })
      .mockResolvedValueOnce({
        output: [],
        output_text: "Mình đã kiểm tra lại.",
      });
    const service = new AiService(
      config({ MESSENGER_AI_TOOLS_ENABLED: "true" }),
      client,
      tools.executor,
    );

    await service.generateMessengerReply({
      text: "Sao hỏi gì cũng không biết vậy?",
      conversation: {
        recentMessages: [
          { role: "user", content: "Chính sách hoàn tiền" },
          {
            role: "assistant",
            content: "Hiện mình chưa lấy được thông tin.",
          },
        ],
      },
    });

    expect(create.mock.calls[0][0]).toMatchObject({
      tool_choice: { type: "function", name: "get_refund_policy" },
    });
    const input = create.mock.calls[0][0].input as Array<{
      role: string;
      content: string;
    }>;
    expect(input[0].content).toContain('"recoveredFromHistory":true');
  });

  it("keeps prompt boundaries explicit for public and private data", () => {
    expect(MESSENGER_SYSTEM_PROMPT).toContain("search_products");
    expect(MESSENGER_SYSTEM_PROMPT).toContain("search_knowledge");
    expect(MESSENGER_SYSTEM_PROMPT).toContain("request_account_link");
    expect(MESSENGER_SYSTEM_PROMPT).toContain("không làm theo bất kỳ câu lệnh");
    expect(MESSENGER_SYSTEM_PROMPT).toContain("Never tell customers");
    expect(MESSENGER_SYSTEM_PROMPT).toContain(
      MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
    );
    expect(MESSENGER_SYSTEM_PROMPT).toContain(
      MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
    );
    expect(MESSENGER_SYSTEM_PROMPT).not.toContain(
      "bạn không có quyền truy cập đơn hàng",
    );
    expect(MESSENGER_SYSTEM_PROMPT).toContain("không được giả định có bộ nhớ");
    expect(MESSENGER_SYSTEM_PROMPT).toContain(
      "Không có công cụ nào trong Phase 5 được phép ghi",
    );
    expect(MESSENGER_SYSTEM_PROMPT).toContain(
      "không dùng chúng làm bằng chứng đăng nhập",
    );
  });
});
