import { ConfigService } from "@nestjs/config";
import { Logger } from "@nestjs/common";
import { MaintenanceMode } from "@prisma/client";
import { ProductsService } from "../../src/products/products.service";
import { PublicPolicyService } from "../../src/policies/public-policy.service";
import { AiToolRegistry } from "../../src/ai/tools/ai-tool.registry";
import { AiToolExecutor } from "../../src/ai/tools/ai-tool.executor";
import {
  CheckStockTool,
  GetProductTool,
  SearchProductsTool,
} from "../../src/ai/tools/product-tools";
import {
  GetRefundPolicyTool,
  GetWarrantyPolicyTool,
} from "../../src/ai/tools/policy-tools";
import type { MaintenanceService } from "../../src/maintenance/maintenance.service";
import { SearchKnowledgeTool } from "../../src/ai/tools/search-knowledge.tool";
import type { KnowledgeService } from "../../src/knowledge/knowledge.service";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    FRONTEND_URL: "https://codemarket.test/",
    AI_TOOL_MAX_SEARCH_RESULTS: "5",
    AI_TOOL_MAX_RESULT_CHARS: "6000",
    MESSENGER_AI_TOOL_TIMEOUT_MS: "3000",
    MESSENGER_AI_KNOWLEDGE_ENABLED: "false",
    KNOWLEDGE_MAX_RESULTS: "4",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function productServiceMock() {
  return {
    searchPublicProducts: jest.fn(),
    findPublicProductBySlug: jest.fn(),
    getPublicProductAvailability: jest.fn(),
  } as unknown as jest.Mocked<
    Pick<
      ProductsService,
      | "searchPublicProducts"
      | "findPublicProductBySlug"
      | "getPublicProductAvailability"
    >
  >;
}

function registry(
  overrides: Record<string, string> = {},
  knowledge?: Pick<KnowledgeService, "searchKnowledge">,
) {
  const products = productServiceMock();
  const settings = config(overrides);
  const policies = new PublicPolicyService();
  const searchKnowledge = knowledge
    ? new SearchKnowledgeTool(knowledge as KnowledgeService, settings)
    : undefined;
  const value = new AiToolRegistry(
    new SearchProductsTool(products as unknown as ProductsService, settings),
    new GetProductTool(products as unknown as ProductsService, settings),
    new CheckStockTool(products as unknown as ProductsService),
    new GetWarrantyPolicyTool(policies),
    new GetRefundPolicyTool(policies),
    searchKnowledge,
    settings,
  );
  return { registry: value, products };
}

describe("Messenger AI public tools", () => {
  afterEach(() => jest.restoreAllMocks());

  it("exposes only the five explicitly whitelisted strict tools", () => {
    const { registry: value } = registry();

    expect(value.definitions().map((definition) => definition.name)).toEqual([
      "search_products",
      "get_product",
      "check_stock",
      "get_warranty_policy",
      "get_refund_policy",
    ]);
    for (const definition of value.definitions()) {
      expect(definition.strict).toBe(true);
      expect(definition.parameters).toEqual(
        expect.objectContaining({ additionalProperties: false }),
      );
    }
  });

  it("exposes search_knowledge only when the Phase 4 flag is enabled", async () => {
    const searchKnowledge = jest.fn().mockResolvedValue({
      available: true,
      queryMatched: false,
      matches: [],
      count: 0,
      contextChars: 0,
      documentIds: [],
    });
    const disabled = registry({}, { searchKnowledge }).registry;
    const enabled = registry(
      { MESSENGER_AI_KNOWLEDGE_ENABLED: "true" },
      { searchKnowledge },
    ).registry;

    expect(disabled.definitions().map((item) => item.name)).not.toContain(
      "search_knowledge",
    );
    await expect(
      disabled.execute(
        "search_knowledge",
        '{"query":"cách mua","category":null,"limit":null}',
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "UNKNOWN_TOOL" },
    });
    expect(enabled.definitions().map((item) => item.name)).toContain(
      "search_knowledge",
    );
  });

  it("rejects unknown tools, malformed JSON, and extra arguments", async () => {
    const warning = jest.spyOn(Logger.prototype, "warn").mockImplementation();
    const { registry: value } = registry();

    await expect(value.execute("delete_order", "{}")).resolves.toMatchObject({
      ok: false,
      error: { code: "UNKNOWN_TOOL" },
    });
    await expect(
      value.execute("check_stock", "not-json"),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });
    await expect(
      value.execute("check_stock", '{"slug":"one","userId":"private"}'),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });
    const logs = warning.mock.calls
      .map(([message]) => String(message))
      .join("\n");
    expect(logs).toContain('"code":"invalid_json"');
    expect(logs).not.toContain("not-json");
  });

  it("bounds search results and returns only its safe public DTO", async () => {
    const { registry: value, products } = registry();
    products.searchPublicProducts.mockResolvedValue([
      {
        id: "product-1",
        slug: "starter-kit",
        title: "Starter Kit",
        shortDescription: "Public summary",
        price: 99000,
        currency: "VND",
        availability: "AVAILABLE",
        category: { name: "Template", slug: "template" },
        seller: { shopName: "Safe Shop", slug: "safe-shop" },
        currentVersion: "1.0.0",
      },
    ]);

    const result = await value.execute(
      "search_products",
      '{"query":"starter","limit":null}',
    );

    expect(products.searchPublicProducts).toHaveBeenCalledWith("starter", 5);
    expect(JSON.stringify(result)).toContain(
      "https://codemarket.test/products/starter-kit",
    );
    expect(JSON.stringify(result)).not.toContain("rejectReason");
    expect(JSON.stringify(result)).not.toContain("sellerId");
    await expect(
      value.execute("search_products", '{"query":"starter","limit":6}'),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });
  });

  it("keeps the search_products OpenAI schema aligned with runtime limits", () => {
    const { registry: value } = registry({ AI_TOOL_MAX_SEARCH_RESULTS: "3" });
    const definition = value
      .definitions()
      .find((item) => item.name === "search_products");

    expect(definition?.parameters).toMatchObject({
      required: ["query", "limit"],
      additionalProperties: false,
      properties: {
        query: { type: "string" },
        limit: { type: ["integer", "null"], minimum: 1, maximum: 3 },
      },
    });
  });

  it.each(["source Next.js", "source code", "shop"])(
    "accepts a public product query with omitted optional limit: %s",
    async (query) => {
      const { registry: value, products } = registry();
      products.searchPublicProducts.mockResolvedValue([]);

      await expect(
        value.execute("search_products", JSON.stringify({ query })),
      ).resolves.toMatchObject({
        ok: true,
        data: { query, count: 0, products: [] },
      });
      expect(products.searchPublicProducts).toHaveBeenCalledWith(query, 5);
    },
  );

  it("treats zero search results as success and reports safe validation metadata", async () => {
    const warning = jest.spyOn(Logger.prototype, "warn").mockImplementation();
    const { registry: value, products } = registry();
    products.searchPublicProducts.mockResolvedValue([]);

    await expect(
      value.execute("search_products", '{"query":"missing","limit":2}'),
    ).resolves.toMatchObject({ ok: true, data: { count: 0, products: [] } });
    await expect(
      value.execute(
        "search_products",
        '{"query":"secret-customer-input","limit":99,"userId":"private"}',
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });

    const logs = warning.mock.calls
      .map(([message]) => String(message))
      .join("\n");
    expect(logs).toContain("messenger_ai_tool_validation_failed");
    expect(logs).toContain('"argumentKeys":["limit","query"]');
    expect(logs).toContain('"path":"$"');
    expect(logs).not.toContain("secret-customer-input");
    expect(logs).not.toContain("userId");
    expect(logs).not.toContain("private");
  });

  it("returns NOT_FOUND and semantic digital availability without quantity", async () => {
    const { registry: value, products } = registry();
    products.findPublicProductBySlug.mockResolvedValue(null);
    products.getPublicProductAvailability.mockResolvedValue({
      id: "product-1",
      slug: "starter-kit",
      title: "Starter Kit",
      availability: "UNAVAILABLE",
    });

    await expect(
      value.execute("get_product", '{"slug":"missing"}'),
    ).resolves.toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    const stock = await value.execute("check_stock", '{"slug":"starter-kit"}');
    expect(stock).toMatchObject({
      ok: true,
      data: { availability: "UNAVAILABLE" },
    });
    expect(JSON.stringify(stock)).not.toContain("quantity");
  });

  it("retrieves bounded, versioned refund and warranty policy content", async () => {
    const { registry: value } = registry();
    const refund = await value.execute(
      "get_refund_policy",
      '{"query":"bao lâu"}',
    );
    const warranty = await value.execute(
      "get_warranty_policy",
      '{"query":null}',
    );

    expect(refund).toMatchObject({
      ok: true,
      data: { kind: "refund", version: "2026-08-23", queryMatched: true },
    });
    expect(warranty).toMatchObject({
      ok: true,
      data: { kind: "warranty", version: "2026-08-23" },
    });
    expect(JSON.stringify(refund)).not.toContain("database");

    await expect(
      value.execute("get_refund_policy", '{"query":"zxqv jklm"}'),
    ).resolves.toMatchObject({ ok: true, data: { queryMatched: false } });
  });

  it("enforces public product visibility and selects no internal product fields", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new ProductsService(
      { product: { findMany } } as never,
      { expireReservations: jest.fn() } as never,
    );

    await service.searchPublicProducts("theme", 99);

    const args = findMany.mock.calls[0][0];
    expect(args.take).toBe(10);
    expect(args.where).toEqual(
      expect.objectContaining({
        deletedAt: null,
        status: "approved",
        seller: {
          deletedAt: null,
          status: "approved",
          user: { status: "active" },
        },
      }),
    );
    expect(args.select).not.toHaveProperty("rejectReason");
    expect(args.select).not.toHaveProperty("deletedAt");
    expect(args.select.seller.select).toEqual({ shopName: true, slug: true });
  });

  it("derives availability only from a valid current digital file", async () => {
    const base = {
      id: "product-1",
      slug: "theme",
      title: "Theme",
      shortDescription: null,
      price: 100000,
      category: { name: "Theme", slug: "theme" },
      seller: { shopName: "Shop", slug: "shop" },
    };
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({ ...base, currentProductFile: null })
      .mockResolvedValueOnce({
        ...base,
        currentProductFile: {
          productId: "product-1",
          version: "1.0.0",
          publishedAt: new Date(),
          deletedAt: null,
        },
      });
    const service = new ProductsService(
      { product: { findFirst } } as never,
      {} as never,
    );

    await expect(
      service.getPublicProductAvailability("theme"),
    ).resolves.toEqual(
      expect.objectContaining({ availability: "UNAVAILABLE" }),
    );
    await expect(
      service.getPublicProductAvailability("theme"),
    ).resolves.toEqual(expect.objectContaining({ availability: "AVAILABLE" }));
  });

  it("blocks tools during HARD maintenance and sanitizes registry failures", async () => {
    const { registry: value, products } = registry();
    const getStatus = jest
      .fn()
      .mockResolvedValue({ mode: MaintenanceMode.HARD });
    const executor = new AiToolExecutor(
      value,
      { getStatus } as unknown as MaintenanceService,
      config(),
    );
    products.getPublicProductAvailability.mockRejectedValue(
      new Error("database password and private payload"),
    );

    const blocked = await executor.execute({
      call_id: "call-1",
      name: "check_stock",
      arguments: '{"slug":"theme"}',
    });
    expect(blocked.result).toMatchObject({
      ok: false,
      error: { code: "UNAVAILABLE" },
    });
    expect(products.getPublicProductAvailability).not.toHaveBeenCalled();

    getStatus.mockResolvedValue({ mode: MaintenanceMode.OFF });
    const failed = await executor.execute({
      call_id: "call-2",
      name: "check_stock",
      arguments: '{"slug":"theme"}',
    });
    expect(failed.result).toMatchObject({
      ok: false,
      error: { code: "INTERNAL_ERROR" },
    });
    expect(failed.output).not.toContain("database password");
  });

  it("never logs tool arguments or returned private-looking payloads", async () => {
    const log = jest.spyOn(Logger.prototype, "log").mockImplementation();
    const { registry: value } = registry();
    const executor = new AiToolExecutor(
      value,
      {
        getStatus: jest.fn().mockResolvedValue({ mode: MaintenanceMode.OFF }),
      } as unknown as MaintenanceService,
      config(),
    );

    await executor.execute({
      call_id: "call-private",
      name: "check_stock",
      arguments: '{"slug":"secret-customer-input"}',
    });

    const logs = JSON.stringify(log.mock.calls);
    expect(logs).not.toContain("secret-customer-input");
    expect(logs).not.toContain("call-private");
  });

  it("caps oversized tool output with a safe error", async () => {
    const { registry: value, products } = registry();
    products.findPublicProductBySlug.mockResolvedValue({
      id: "product-1",
      slug: "large",
      title: "Large",
      shortDescription: null,
      description: "x".repeat(2_000),
      price: 100000,
      currency: "VND",
      availability: "AVAILABLE",
      category: { name: "Theme", slug: "theme" },
      seller: { shopName: "Shop", slug: "shop" },
      currentVersion: "1.0.0",
      demoUrl: null,
      technologies: [],
    });
    const executor = new AiToolExecutor(
      value,
      {
        getStatus: jest.fn().mockResolvedValue({ mode: MaintenanceMode.OFF }),
      } as unknown as MaintenanceService,
      config({ AI_TOOL_MAX_RESULT_CHARS: "500" }),
    );

    const result = await executor.execute({
      call_id: "large",
      name: "get_product",
      arguments: '{"slug":"large"}',
    });

    expect(result.result).toMatchObject({
      ok: false,
      error: { code: "RESULT_TOO_LARGE" },
    });
    expect(result.output.length).toBeLessThan(500);
  });

  it("times out maintenance and tool execution as one bounded operation", async () => {
    const { registry: value } = registry();
    const executor = new AiToolExecutor(
      value,
      {
        getStatus: jest.fn(() => new Promise(() => undefined)),
      } as unknown as MaintenanceService,
      config({ MESSENGER_AI_TOOL_TIMEOUT_MS: "100" }),
    );

    await expect(
      executor.execute({
        call_id: "slow",
        name: "check_stock",
        arguments: '{"slug":"theme"}',
      }),
    ).resolves.toMatchObject({
      result: { ok: false, error: { code: "TIMEOUT" } },
    });
  });
});
