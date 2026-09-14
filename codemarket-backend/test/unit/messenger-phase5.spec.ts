import { ConfigService } from "@nestjs/config";
import { MessengerLinkStatus, OrderStatus, Prisma } from "@prisma/client";
import { AiToolRegistry } from "../../src/ai/tools/ai-tool.registry";
import {
  GetMyOrdersTool,
  GetOrderStatusTool,
  RequestAccountLinkTool,
} from "../../src/ai/tools/messenger-private-tools";
import type { AiTool } from "../../src/ai/tools/ai-tool.types";
import { MessengerAccountLinkService } from "../../src/messenger/messenger-account-link.service";
import { MessengerConversationService } from "../../src/messenger/messenger-conversation.service";
import { OrdersService } from "../../src/orders/orders.service";
import { AiService } from "../../src/ai/ai.service";
import { PaymentsService } from "../../src/payments/payments.service";
import { RefundsService } from "../../src/refunds/refunds.service";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    FRONTEND_URL: "https://codemarket.test",
    MESSENGER_ACCOUNT_LINKING_ENABLED: "true",
    MESSENGER_PRIVATE_TOOLS_ENABLED: "true",
    MESSENGER_LINK_TOKEN_TTL_MINUTES: "15",
    MESSENGER_LINK_TOKEN_RATE_LIMIT: "3",
    MESSENGER_CONVERSATION_MEMORY_ENABLED: "true",
    MESSENGER_CONTEXT_RECENT_MESSAGES: "3",
    MESSENGER_CONTEXT_MAX_CHARS: "1000",
    MESSENGER_SUMMARY_TRIGGER_MESSAGES: "4",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function fakeTool(name: AiTool["name"], scope?: AiTool["scope"]): AiTool {
  return {
    name,
    scope,
    definition: {
      type: "function",
      name,
      strict: true,
      parameters: {
        type: "object",
        properties: {},
        required: [],
        additionalProperties: false,
      },
    },
    execute: jest.fn().mockResolvedValue({ ok: true, data: {} }),
  };
}

describe("Messenger Phase 5 authorization", () => {
  it("registers private tools only for a trusted linked context", async () => {
    const publicTools = [
      fakeTool("search_products"),
      fakeTool("get_product"),
      fakeTool("check_stock"),
      fakeTool("get_warranty_policy"),
      fakeTool("get_refund_policy"),
    ];
    const requestLink = fakeTool("request_account_link", "UNLINKED");
    const privateTools = [
      fakeTool("get_my_orders", "PRIVATE"),
      fakeTool("get_order_status", "PRIVATE"),
      fakeTool("get_payment_status", "PRIVATE"),
      fakeTool("get_refund_status", "PRIVATE"),
    ];
    const registry = new AiToolRegistry(
      publicTools[0] as never,
      publicTools[1] as never,
      publicTools[2] as never,
      publicTools[3] as never,
      publicTools[4] as never,
      undefined,
      config(),
      requestLink as never,
      privateTools[0] as never,
      privateTools[1] as never,
      privateTools[2] as never,
      privateTools[3] as never,
    );

    const unlinked = registry.definitions({
      conversationId: "conversation-1",
      linked: false,
    });
    expect(unlinked.map((item) => item.name)).toContain("request_account_link");
    expect(unlinked.map((item) => item.name)).not.toContain("get_my_orders");
    expect(
      registry
        .definitions({
          conversationId: "conversation-1",
          linked: false,
          canRequestAccountLink: false,
        })
        .map((item) => item.name),
    ).not.toContain("request_account_link");

    const linked = registry.definitions({
      conversationId: "conversation-1",
      linked: true,
      linkedUserId: "user-1",
    });
    expect(linked.map((item) => item.name)).not.toContain(
      "request_account_link",
    );
    expect(linked.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        "get_my_orders",
        "get_order_status",
        "get_payment_status",
        "get_refund_status",
      ]),
    );
    const privateDisabled = new AiToolRegistry(
      publicTools[0] as never,
      publicTools[1] as never,
      publicTools[2] as never,
      publicTools[3] as never,
      publicTools[4] as never,
      undefined,
      config({ MESSENGER_PRIVATE_TOOLS_ENABLED: "false" }),
      requestLink as never,
      privateTools[0] as never,
      privateTools[1] as never,
      privateTools[2] as never,
      privateTools[3] as never,
    );
    const disabledNames = privateDisabled
      .definitions({
        conversationId: "conversation-1",
        linked: true,
        linkedUserId: "user-1",
      })
      .map((item) => item.name);
    expect(disabledNames).not.toContain("get_my_orders");
    expect(disabledNames).not.toContain("get_order_status");
    expect(disabledNames).not.toContain("get_payment_status");
    expect(disabledNames).not.toContain("get_refund_status");
    await expect(
      registry.execute("get_order_status", '{"orderIdOrCode":"order-1"}', {
        conversationId: "conversation-1",
        linked: false,
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: "UNKNOWN_TOOL" } });
  });

  it("never accepts userId from the model and revalidates the link", async () => {
    const orders = { findMessengerOwnedOrder: jest.fn() };
    const conversations = {
      getTrustedContext: jest.fn().mockResolvedValue({
        conversationId: "conversation-1",
        linkStatus: MessengerLinkStatus.UNLINKED,
      }),
    };
    const tool = new GetOrderStatusTool(
      orders as never,
      conversations as never,
    );
    await expect(
      tool.execute(
        { orderIdOrCode: "order-1", userId: "attacker" },
        {
          conversationId: "conversation-1",
          linked: true,
          linkedUserId: "user-1",
        },
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });

    await expect(
      tool.execute(
        { orderIdOrCode: "order-1" },
        {
          conversationId: "conversation-1",
          linked: true,
          linkedUserId: "user-1",
        },
      ),
    ).resolves.toMatchObject({ ok: false, error: { code: "UNAVAILABLE" } });
    expect(orders.findMessengerOwnedOrder).not.toHaveBeenCalled();
  });

  it("uses the revalidated linked user for get_my_orders", async () => {
    const orders = { findMessengerOrders: jest.fn().mockResolvedValue([]) };
    const conversations = {
      getTrustedContext: jest.fn().mockResolvedValue({
        conversationId: "conversation-1",
        linkStatus: MessengerLinkStatus.LINKED,
        linkedUserId: "user-1",
      }),
    };
    const tool = new GetMyOrdersTool(orders as never, conversations as never);

    await expect(
      tool.execute(
        { limit: 1, status: null },
        {
          conversationId: "conversation-1",
          linked: true,
          linkedUserId: "user-1",
        },
      ),
    ).resolves.toEqual({ ok: true, data: { count: 0, orders: [] } });
    expect(conversations.getTrustedContext).toHaveBeenCalledWith(
      "conversation-1",
    );
    expect(orders.findMessengerOrders).toHaveBeenCalledWith("user-1", {
      limit: 1,
    });
  });

  it("returns NOT_FOUND for an order outside the linked user's ownership", async () => {
    const orders = {
      findMessengerOwnedOrder: jest.fn().mockResolvedValue(null),
    };
    const conversations = {
      getTrustedContext: jest.fn().mockResolvedValue({
        conversationId: "conversation-1",
        linkStatus: MessengerLinkStatus.LINKED,
        linkedUserId: "user-1",
      }),
    };
    const tool = new GetOrderStatusTool(
      orders as never,
      conversations as never,
    );

    await expect(
      tool.execute(
        { orderIdOrCode: "foreign-order" },
        {
          conversationId: "conversation-1",
          linked: true,
          linkedUserId: "user-1",
        },
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND", message: "Không tìm thấy dữ liệu phù hợp." },
    });
    expect(orders.findMessengerOwnedOrder).toHaveBeenCalledWith(
      "user-1",
      "foreign-order",
    );
  });

  it("queries orders with ownership in the database predicate", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new OrdersService(
      { order: { findFirst } } as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.findMessengerOwnedOrder("user-1", "CM-123"),
    ).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: "user-1",
          deletedAt: null,
          OR: [{ id: "CM-123" }, { orderNumber: "CM-123" }],
        }),
      }),
    );
  });

  it("owner-filters payment/refund lookups and selects no gateway or bank internals", async () => {
    const paymentFind = jest.fn().mockResolvedValue(null);
    const payments = new PaymentsService(
      { order: { findFirst: paymentFind } } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(
      payments.getMessengerPaymentStatus("user-1", "CM-123"),
    ).resolves.toBeNull();
    const paymentArgs = paymentFind.mock.calls[0][0];
    expect(paymentArgs.where.userId).toBe("user-1");
    expect(paymentArgs.select.payments.select).not.toHaveProperty(
      "providerData",
    );
    expect(paymentArgs.select.payments.select).not.toHaveProperty("rawWebhook");
    expect(paymentArgs.select.payments.select).not.toHaveProperty(
      "checkoutUrl",
    );

    const refundFind = jest.fn().mockResolvedValue(null);
    const refunds = new RefundsService(
      { refund: { findFirst: refundFind } } as never,
      {} as never,
    );
    await expect(
      refunds.getMessengerRefundStatus("user-1", "CM-123"),
    ).resolves.toBeNull();
    const refundArgs = refundFind.mock.calls[0][0];
    expect(refundArgs.where.buyerId).toBe("user-1");
    expect(refundArgs.select).not.toHaveProperty("refundAccountNumber");
    expect(refundArgs.select).not.toHaveProperty("adminNote");
    expect(refundArgs.select).not.toHaveProperty("metadata");
  });

  it("removes linked capability for blocked users without offering a relink", async () => {
    const service = new MessengerConversationService(
      {
        messengerConversation: {
          findUnique: jest.fn().mockResolvedValue({
            id: "conversation-1",
            pageId: "page-1",
            psid: "psid-1",
            linkStatus: MessengerLinkStatus.LINKED,
            user: { id: "user-1", status: "blocked", deletedAt: null },
          }),
        },
      } as never,
      config(),
    );
    await expect(service.getTrustedContext("conversation-1")).resolves.toEqual(
      expect.objectContaining({
        linkStatus: MessengerLinkStatus.LINKED,
      }),
    );
    await expect(
      service.getTrustedContext("conversation-1"),
    ).resolves.not.toHaveProperty("linkedUserId");
  });
});

describe("Messenger Phase 5 persistence and link tokens", () => {
  it("treats the persistent MID unique constraint as the dedupe source", async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError("duplicate", {
      code: "P2002",
      clientVersion: "test",
    });
    const service = new MessengerConversationService(
      { $transaction: jest.fn().mockRejectedValue(duplicate) } as never,
      config(),
    );
    await expect(
      service.recordInbound({
        senderPsid: "psid",
        recipientPageId: "page",
        mid: "mid-1",
        text: "hello",
      }),
    ).resolves.toEqual({ duplicate: true });
  });

  it("stores only a SHA-256 token hash and revokes older pending tokens", async () => {
    const create = jest.fn().mockResolvedValue({});
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerConversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: "conversation-1",
          linkStatus: MessengerLinkStatus.UNLINKED,
          userId: null,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      messengerAccountLinkToken: {
        count: jest.fn().mockResolvedValue(0),
        updateMany,
        create,
      },
    };
    const service = new MessengerAccountLinkService(
      {
        messengerAccountLinkToken: {
          findUnique: jest.fn().mockResolvedValue({
            conversationId: "conversation-1",
          }),
        },
        $transaction: jest.fn((callback) => callback(tx)),
      } as never,
      config(),
    );
    const result = await service.issue("conversation-1");
    const rawToken = new URL(result.url).searchParams.get("token")!;
    const storedHash = create.mock.calls[0][0].data.tokenHash;
    expect(rawToken).toHaveLength(43);
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toContain(rawToken);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          conversationId: "conversation-1",
          consumedAt: null,
          revokedAt: null,
        }),
      }),
    );
  });

  it("consumes a valid token once with guarded atomic update", async () => {
    let consumedAt: Date | null = null;
    const token = {
      id: "token-1",
      conversationId: "conversation-1",
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      get consumedAt() {
        return consumedAt;
      },
      conversation: {
        id: "conversation-1",
        linkStatus: MessengerLinkStatus.PENDING,
        userId: null,
      },
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerAccountLinkToken: {
        findUnique: jest.fn(async () => token),
        updateMany: jest.fn(async ({ data }) => {
          if (consumedAt) return { count: 0 };
          consumedAt = data.consumedAt;
          return { count: 1 };
        }),
      },
      messengerConversation: { update: jest.fn().mockResolvedValue({}) },
      user: { findFirst: jest.fn().mockResolvedValue({ id: "user-1" }) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new MessengerAccountLinkService(
      {
        messengerAccountLinkToken: {
          findUnique: jest.fn().mockResolvedValue({
            conversationId: "conversation-1",
          }),
        },
        $transaction: jest.fn((callback) => callback(tx)),
      } as never,
      config(),
    );
    await expect(service.confirm("a".repeat(43), "user-1")).resolves.toEqual({
      linked: true,
    });
    await expect(service.confirm("a".repeat(43), "user-1")).rejects.toThrow();
    expect(tx.messengerAccountLinkToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          consumedAt: null,
          revokedAt: null,
          expiresAt: expect.any(Object),
        }),
      }),
    );
  });

  it("blocks an account conflict without consuming the token", async () => {
    const updateMany = jest.fn();
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerAccountLinkToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "token-1",
          conversationId: "conversation-1",
          expiresAt: new Date(Date.now() + 60_000),
          consumedAt: null,
          revokedAt: null,
          conversation: {
            id: "conversation-1",
            linkStatus: MessengerLinkStatus.LINKED,
            userId: "user-other",
          },
        }),
        updateMany,
      },
    };
    const service = new MessengerAccountLinkService(
      {
        messengerAccountLinkToken: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ conversationId: "conversation-1" }),
        },
        $transaction: jest.fn((callback) => callback(tx)),
      } as never,
      config(),
    );
    await expect(
      service.confirm("b".repeat(43), "user-2"),
    ).rejects.toMatchObject({
      status: 409,
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it.each([
    [
      "expired",
      {
        expiresAt: new Date(Date.now() - 1),
        consumedAt: null,
        revokedAt: null,
      },
    ],
    [
      "consumed",
      {
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: new Date(),
        revokedAt: null,
      },
    ],
    [
      "revoked",
      {
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        revokedAt: new Date(),
      },
    ],
  ])("rejects a %s token without binding", async (_label, state) => {
    const conversationUpdate = jest.fn();
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerAccountLinkToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "token-1",
          conversationId: "conversation-1",
          ...state,
          conversation: {
            id: "conversation-1",
            linkStatus: MessengerLinkStatus.PENDING,
            userId: null,
          },
        }),
      },
      messengerConversation: { update: conversationUpdate },
    };
    const service = new MessengerAccountLinkService(
      {
        messengerAccountLinkToken: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ conversationId: "conversation-1" }),
        },
        $transaction: jest.fn((callback) => callback(tx)),
      } as never,
      config(),
    );
    await expect(
      service.confirm("c".repeat(43), "user-1"),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(conversationUpdate).not.toHaveBeenCalled();
  });

  it("request_account_link is a signal and cannot receive identity arguments", async () => {
    const tool = new RequestAccountLinkTool();
    await expect(tool.execute({})).resolves.toEqual({
      ok: true,
      data: { action: "REQUEST_ACCOUNT_LINK" },
    });
    await expect(tool.execute({ psid: "secret" })).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });
  });

  it("bounds memory and preserves chronological role order", async () => {
    const prisma = {
      messengerConversation: {
        findUnique: jest.fn().mockResolvedValue({ summary: "Earlier context" }),
      },
      messengerMessage: {
        findMany: jest.fn().mockResolvedValue([
          { role: "ASSISTANT", text: "third" },
          { role: "USER", text: "second" },
          { role: "ASSISTANT", text: "first" },
        ]),
      },
    };
    const service = new MessengerConversationService(prisma as never, config());
    const context = await service.buildContext("conversation-1", "current");
    expect(context.summary).toBe("Earlier context");
    expect(context.recentMessages).toEqual([
      { role: "assistant", content: "first" },
      { role: "user", content: "second" },
      { role: "assistant", content: "third" },
    ]);
    expect(JSON.stringify(context).length).toBeLessThan(1000);
  });

  it("sends summary, recent turns, then current text to Responses", async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ output_text: "Tiếp tục nhé." });
    const service = new AiService(
      config({
        MESSENGER_AI_ENABLED: "true",
        MESSENGER_AI_TOOLS_ENABLED: "false",
        OPENAI_API_KEY: "test-key",
      }),
      { responses: { create } },
    );
    await service.generateMessengerReply({
      text: "Còn gói đó thì sao?",
      conversation: {
        summary: "Khách đang xem template.",
        recentMessages: [
          { role: "user", content: "Cho tôi xem gói A" },
          { role: "assistant", content: "Gói A đang khả dụng." },
        ],
      },
    });
    const input = create.mock.calls[0][0].input;
    expect(input).toEqual([
      expect.objectContaining({
        role: "developer",
        content: expect.stringContaining("Trusted current runtime context"),
      }),
      expect.objectContaining({
        role: "user",
        content: expect.stringContaining("Khách đang xem template"),
      }),
      { role: "user", content: "Cho tôi xem gói A" },
      { role: "assistant", content: "Gói A đang khả dụng." },
      { role: "user", content: "Còn gói đó thì sao?" },
    ]);
  });
});
