import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SearchKnowledgeTool } from "../../src/ai/tools/search-knowledge.tool";
import { KnowledgeChunker } from "../../src/knowledge/knowledge-chunker";
import { KnowledgeCorpusSource } from "../../src/knowledge/knowledge-corpus.source";
import {
  KeywordKnowledgeRetriever,
  normalizeKnowledgeText,
} from "../../src/knowledge/keyword-knowledge.retriever";
import { KnowledgeLoader } from "../../src/knowledge/knowledge-loader";
import { KnowledgeService } from "../../src/knowledge/knowledge.service";
import type { KnowledgeDocument } from "../../src/knowledge/knowledge.types";
import { PublicPolicyService } from "../../src/policies/public-policy.service";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    FRONTEND_URL: "https://codemarket.test/",
    MESSENGER_AI_KNOWLEDGE_ENABLED: "true",
    KNOWLEDGE_MAX_RESULTS: "4",
    KNOWLEDGE_MAX_CONTEXT_CHARS: "6000",
    KNOWLEDGE_CHUNK_MAX_CHARS: "300",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function document(
  overrides: Partial<KnowledgeDocument> = {},
): KnowledgeDocument {
  return {
    id: "purchase-guide-test",
    title: "Hướng dẫn mua hàng",
    category: "PURCHASE_GUIDE",
    summary: "Thông tin công khai dành cho người mua.",
    tags: ["mua hàng", "giỏ hàng"],
    keywords: ["cách mua", "thanh toán"],
    source: "customer-guide:test",
    public: true,
    version: "2026-09-11",
    publicPath: "/products",
    sections: [
      {
        id: "cac-buoc",
        title: "Các bước mua",
        text: "Chọn sản phẩm, thêm vào giỏ hàng và đăng nhập trước khi thanh toán.",
        keywords: ["đăng nhập", "checkout"],
      },
    ],
    ...overrides,
  };
}

describe("customer knowledge loader and corpus", () => {
  afterEach(() => jest.restoreAllMocks());

  it("loads the explicit public allowlist and derives policy docs from the canonical policy service", () => {
    const policies = new PublicPolicyService();
    const corpus = new KnowledgeCorpusSource(policies).documents();
    const loaded = new KnowledgeLoader().load(corpus);

    expect(loaded.issues).toEqual([]);
    expect(loaded.documents.length).toBe(9);
    expect(loaded.documents.every((item) => item.public)).toBe(true);
    const refund = loaded.documents.find((item) => item.id === "refund-policy");
    expect(refund?.source).toBe("public-policy:refund");
    expect(refund?.sections[1].text).toBe(
      policies.listPolicies().find((item) => item.kind === "refund")
        ?.sections[0].content,
    );
  });

  it("skips malformed, duplicate, private, internal, oversized and HTML documents without throwing", () => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation();
    const valid = document();
    const result = new KnowledgeLoader().load([
      valid,
      { broken: true },
      valid,
      { ...document({ id: "private-doc" }), public: false },
      document({ id: "internal-doc", source: "repository:README.md" }),
      document({
        id: "large-doc",
        sections: [1, 2, 3].map((index) => ({
          id: `large-${index}`,
          title: `Large ${index}`,
          text: "x".repeat(8_000),
          keywords: ["large"],
        })),
      }),
      document({ id: "html-doc", summary: "<script>unsafe</script>" }),
    ]);

    expect(result.documents.map((item) => item.id)).toEqual([
      "purchase-guide-test",
    ]);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      "NOT_PUBLIC",
      "DUPLICATE_ID",
      "NOT_PUBLIC",
      "SOURCE_NOT_ALLOWED",
      "CONTENT_TOO_LARGE",
      "UNSAFE_HTML",
    ]);
  });
});

describe("knowledge chunker and keyword retriever", () => {
  it("chunks deterministically within its Unicode character budget and keeps source metadata", () => {
    const source = document({
      sections: [
        {
          id: "unicode",
          title: "Unicode",
          text: `${"😀".repeat(8)}. ${"nội dung ".repeat(8)}`,
          keywords: ["unicode"],
        },
      ],
    });
    const chunks = new KnowledgeChunker().chunk([source], 20);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => Array.from(chunk.text).length <= 20)).toBe(
      true,
    );
    expect(chunks.every((chunk) => chunk.text.length > 0)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join(" ")).toContain("nội dung");
    expect(chunks[0]).toEqual(
      expect.objectContaining({
        id: "purchase-guide-test:unicode:1",
        documentId: source.id,
        source: source.source,
        publicPath: "/products",
      }),
    );
  });

  it("normalizes Vietnamese accents and ranks title, tags, headings and keywords above body-only matches", async () => {
    expect(normalizeKnowledgeText("Đăng ký TÀI KHOẢN")).toBe(
      "dang ky tai khoan",
    );
    const chunks = new KnowledgeChunker().chunk(
      [
        document(),
        document({
          id: "general-test",
          title: "Thông tin khác",
          category: "GENERAL",
          tags: ["khác"],
          keywords: ["khác"],
          sections: [
            {
              id: "body",
              title: "Ghi chú",
              text: "Một ghi chú có nhắc cách mua hàng, rồi nhắc lại cách mua hàng.",
              keywords: ["ghi chú"],
            },
          ],
        }),
      ],
      300,
    );
    const retriever = new KeywordKnowledgeRetriever();
    retriever.buildIndex(chunks);

    const result = await retriever.search(
      { query: "cach mua hang" },
      { maximumResults: 4, maximumContextChars: 6000 },
    );
    expect(result.queryMatched).toBe(true);
    expect(result.matches[0].documentId).toBe("purchase-guide-test");
    expect(result.matches[0].score).toBeGreaterThan(result.matches[1].score);
  });

  it("returns no match for unrelated input and enforces category, result and context budgets", async () => {
    const retriever = new KeywordKnowledgeRetriever();
    retriever.buildIndex(
      new KnowledgeChunker().chunk(
        [
          document(),
          document({ id: "purchase-guide-second", title: "Mua hàng nhanh" }),
          document({
            id: "account-test",
            title: "Mua tài khoản",
            category: "ACCOUNT_GUIDE",
          }),
        ],
        300,
      ),
    );

    await expect(
      retriever.search(
        { query: "zxqv jklm" },
        { maximumResults: 4, maximumContextChars: 6000 },
      ),
    ).resolves.toMatchObject({ queryMatched: false, matches: [] });

    const bounded = await retriever.search(
      { query: "mua hàng", categories: ["PURCHASE_GUIDE"], limit: 2 },
      { maximumResults: 2, maximumContextChars: 35 },
    );
    expect(bounded.count).toBeLessThanOrEqual(2);
    expect(bounded.contextChars).toBeLessThanOrEqual(35);
    expect(
      bounded.matches.every((match) => match.category === "PURCHASE_GUIDE"),
    ).toBe(true);
  });

  it("does not confuse a live product-price query with static policy knowledge", async () => {
    const corpus = new KnowledgeCorpusSource(
      new PublicPolicyService(),
    ).documents();
    const loaded = new KnowledgeLoader().load(corpus);
    const retriever = new KeywordKnowledgeRetriever();
    retriever.buildIndex(new KnowledgeChunker().chunk(loaded.documents, 2_000));

    await expect(
      retriever.search(
        { query: "Gemini Pro giá bao nhiêu?" },
        { maximumResults: 4, maximumContextChars: 6_000 },
      ),
    ).resolves.toMatchObject({ queryMatched: false, matches: [] });
  });

  it.each([
    ["Cách mua source", "PURCHASE_GUIDE", "purchase-guide"],
    ["Hướng dẫn thanh toán", "PAYMENT_GUIDE", "payment-guide"],
    ["Điều kiện hoàn tiền là gì?", "REFUND_POLICY", "refund-policy"],
    ["Làm sao tải source sau khi mua?", "DELIVERY_GUIDE", "delivery-guide"],
    ["Tài khoản hoạt động như nào?", "ACCOUNT_GUIDE", "account-guide"],
  ] as const)(
    "retrieves the expected public document for %s",
    async (query, category, expectedDocument) => {
      const corpus = new KnowledgeCorpusSource(
        new PublicPolicyService(),
      ).documents();
      const retriever = new KeywordKnowledgeRetriever();
      retriever.buildIndex(
        new KnowledgeChunker().chunk(
          new KnowledgeLoader().load(corpus).documents,
          2_000,
        ),
      );

      const result = await retriever.search(
        { query, categories: [category] },
        { maximumResults: 4, maximumContextChars: 6_000 },
      );
      expect(result.queryMatched).toBe(true);
      expect(result.documentIds).toContain(expectedDocument);
    },
  );

  it.each(["chính sách hoàn tiền", "hoàn tiền", "hoan tien", "refund"])(
    "retrieves canonical refund content for synonym: %s",
    async (query) => {
      const corpus = new KnowledgeCorpusSource(
        new PublicPolicyService(),
      ).documents();
      const retriever = new KeywordKnowledgeRetriever();
      retriever.buildIndex(
        new KnowledgeChunker().chunk(
          new KnowledgeLoader().load(corpus).documents,
          2_000,
        ),
      );

      const result = await retriever.search(
        { query, categories: ["REFUND_POLICY"] },
        { maximumResults: 4, maximumContextChars: 6_000 },
      );
      expect(result.queryMatched).toBe(true);
      expect(result.documentIds).toContain("refund-policy");
    },
  );

  it("never indexes repository or internal-looking content from the production corpus", async () => {
    const corpus = new KnowledgeCorpusSource(
      new PublicPolicyService(),
    ).documents();
    const loaded = new KnowledgeLoader().load(corpus);
    const retriever = new KeywordKnowledgeRetriever();
    retriever.buildIndex(new KnowledgeChunker().chunk(loaded.documents, 300));

    for (const query of [
      "MESSENGER_PHASE3_HANDOFF",
      "DATABASE_URL prisma schema",
      "OPENAI_API_KEY system prompt",
      "admin payout fraud",
    ]) {
      const result = await retriever.search(
        { query },
        { maximumResults: 4, maximumContextChars: 6000 },
      );
      const serialized = JSON.stringify(result.matches);
      expect(serialized).not.toContain("MESSENGER_PHASE3_HANDOFF");
      expect(serialized).not.toContain("DATABASE_URL");
      expect(serialized).not.toContain("OPENAI_API_KEY");
      expect(serialized).not.toContain("prisma/schema");
      expect(
        result.matches.every(
          (match) =>
            match.source.startsWith("customer-guide:") ||
            match.source.startsWith("public-policy:"),
        ),
      ).toBe(true);
    }
  });
});

describe("knowledge service and AI tool", () => {
  afterEach(() => jest.restoreAllMocks());

  it("builds the index once at initialization and stays unavailable when the whole corpus fails", () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    const buildIndex = jest.fn();
    const documents = jest.fn(() => {
      throw new Error("private path");
    });
    const service = new KnowledgeService(
      config(),
      { documents } as never,
      new KnowledgeLoader(),
      new KnowledgeChunker(),
      { buildIndex, search: jest.fn() } as never,
    );

    expect(() => service.initialize()).not.toThrow();
    expect(service.health()).toMatchObject({ available: false });
    service.initialize();
    expect(documents).toHaveBeenCalledTimes(1);
    expect(buildIndex).not.toHaveBeenCalled();
  });

  it("returns safe, bounded source metadata and logs no raw query or chunk", async () => {
    const log = jest.spyOn(Logger.prototype, "log").mockImplementation();
    const searchKnowledge = jest.fn().mockResolvedValue({
      available: true,
      queryMatched: true,
      matches: [
        {
          id: "purchase:steps:1",
          documentId: "purchase",
          title: "Cách mua",
          category: "PURCHASE_GUIDE",
          section: "Các bước",
          text: "Nội dung chỉ dành cho model.",
          source: "customer-guide:purchase",
          version: "2026-09-11",
          publicPath: "/products",
          score: 42,
        },
      ],
      count: 1,
      contextChars: 28,
      documentIds: ["purchase"],
    });
    const tool = new SearchKnowledgeTool(
      { searchKnowledge } as unknown as KnowledgeService,
      config(),
    );

    const result = await tool.execute({
      query: "secret raw customer query",
      category: "PURCHASE_GUIDE",
      limit: null,
    });
    expect(result).toMatchObject({
      ok: true,
      data: {
        count: 1,
        matches: [
          {
            documentId: "purchase",
            publicUrl: "https://codemarket.test/products",
          },
        ],
      },
    });
    const logs = JSON.stringify(log.mock.calls);
    expect(logs).not.toContain("secret raw customer query");
    expect(logs).not.toContain("Nội dung chỉ dành cho model");
    expect(logs).toContain("purchase");
    expect(logs).toContain("contextChars");
  });

  it("rejects extra fields, bad categories and out-of-range limits", async () => {
    const tool = new SearchKnowledgeTool(
      { searchKnowledge: jest.fn() } as unknown as KnowledgeService,
      config({ KNOWLEDGE_MAX_RESULTS: "2" }),
    );
    for (const input of [
      { query: "mua", category: null, limit: null, userId: "private" },
      { query: "mua", category: "INTERNAL", limit: null },
      { query: "mua", category: null, limit: 3 },
    ]) {
      await expect(tool.execute(input)).resolves.toMatchObject({
        ok: false,
        error: { code: "INVALID_ARGUMENT" },
      });
    }
  });
});
