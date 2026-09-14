import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { NestExpressApplication } from "@nestjs/platform-express";
import { createHmac } from "crypto";
import { MessengerController } from "../../src/messenger/messenger.controller";
import { MessengerService } from "../../src/messenger/messenger.service";
import { sanitizeRequestUrl } from "../../src/common/http/sanitize-request-url.util";
import { AiService } from "../../src/ai/ai.service";
import {
  MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
  MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
} from "../../src/ai/prompts/messenger-system.prompt";
import type { AiMessengerResult } from "../../src/ai/ai.types";
import { MessengerConversationService } from "../../src/messenger/messenger-conversation.service";
import { MessengerAccountLinkService } from "../../src/messenger/messenger-account-link.service";
import {
  HANDOFF_CONFIRMATION,
  MessengerHandoffService,
} from "../../src/messenger/messenger-handoff.service";
import {
  MESSENGER_STARTER_PAYLOADS,
  MESSENGER_STARTERS,
  type MessengerStarterPayload,
} from "../../src/messenger/messenger-conversation-starters";
import { MessengerHandoffReason } from "@prisma/client";

const APP_SECRET = "test-app-secret";
const VERIFY_TOKEN = "test-verify-token";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    META_APP_SECRET: APP_SECRET,
    META_WEBHOOK_VERIFY_TOKEN: VERIFY_TOKEN,
    META_PAGE_ACCESS_TOKEN: "test-page-access-token",
    META_PAGE_ID: "page-1",
    META_GRAPH_API_VERSION: "v26.0",
    META_MESSENGER_TEST_REPLY_ENABLED: "false",
    MESSENGER_AI_ENABLED: "false",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function signature(rawBody: Buffer) {
  return `sha256=${createHmac("sha256", APP_SECRET)
    .update(rawBody)
    .digest("hex")}`;
}

function textEvent(
  mid: string,
  text = "hello",
  overrides: Record<string, unknown> = {},
) {
  return {
    sender: { id: "user-1" },
    recipient: { id: "page-1" },
    timestamp: 1_700_000_000_000,
    message: { mid, text },
    ...overrides,
  };
}

function postbackEvent(
  payload: MessengerStarterPayload,
  timestamp = 1_700_000_000_000,
) {
  return {
    sender: { id: "user-1" },
    recipient: { id: "page-1" },
    timestamp,
    postback: {
      title: MESSENGER_STARTERS[payload].question,
      payload,
    },
  };
}

function pagePayload(events: unknown[]) {
  return {
    object: "page",
    entry: [{ id: "page-1", messaging: events }],
  };
}

function flushImmediate() {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

async function flushDispatch() {
  await flushImmediate();
  await flushImmediate();
}

type AiReplyGenerator = Pick<
  AiService,
  "generateMessengerReply" | "summarizeMessengerConversation"
>;

function aiServiceMock(): jest.Mocked<AiReplyGenerator> {
  return {
    generateMessengerReply: jest.fn(),
    summarizeMessengerConversation: jest.fn(),
  };
}

function persistenceMocks() {
  const mids = new Set<string>();
  const conversations = {
    recordInbound: jest.fn(async (message: { mid: string }) => {
      if (mids.has(message.mid)) return { duplicate: true };
      mids.add(message.mid);
      return {
        duplicate: false,
        messageId: `db-${message.mid}`,
        context: {
          conversationId: "conversation-1",
          pageId: "page-1",
          psid: "user-1",
          linkStatus: "UNLINKED",
        },
      };
    }),
    getTrustedContext: jest.fn().mockResolvedValue({
      conversationId: "conversation-1",
      pageId: "page-1",
      psid: "user-1",
      linkStatus: "UNLINKED",
    }),
    buildContext: jest.fn().mockResolvedValue({ recentMessages: [] }),
    createOutbound: jest.fn().mockResolvedValue({ id: "outbound-1" }),
    markOutboundSent: jest.fn().mockResolvedValue(undefined),
    markOutboundFailed: jest.fn().mockResolvedValue(undefined),
    prepareSummary: jest.fn().mockResolvedValue(undefined),
    applySummary: jest.fn().mockResolvedValue(true),
  } as unknown as MessengerConversationService;
  const links = { issue: jest.fn() } as unknown as MessengerAccountLinkService;
  return { conversations, links };
}

function createMessengerService(
  overrides: Record<string, string> = {},
  aiService: AiReplyGenerator = aiServiceMock(),
  persistence = persistenceMocks(),
  handoff: Pick<
    MessengerHandoffService,
    "canAiRespond" | "requestHumanHandoff"
  > = {
    canAiRespond: jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve(overrides.MESSENGER_AI_ENABLED === "true"),
      ),
    requestHumanHandoff: jest.fn(),
  } as never,
) {
  return new MessengerService(
    config(overrides),
    aiService,
    persistence.conversations,
    persistence.links,
    handoff as MessengerHandoffService,
  );
}

describe("Messenger webhook", () => {
  it("redacts the verify token from request URLs used by logging", () => {
    const sanitized = sanitizeRequestUrl(
      "/api/webhooks/meta/messenger?hub.mode=subscribe&hub.verify_token=do-not-log&hub.challenge=x",
    );

    expect(sanitized).not.toContain("do-not-log");
    expect(sanitized).toContain("hub.verify_token=%5BREDACTED%5D");
  });

  it("redacts Messenger account-link tokens from request URLs", () => {
    const sanitized = sanitizeRequestUrl(
      "/account/connect-messenger?token=do-not-log&source=messenger",
    );
    expect(sanitized).not.toContain("do-not-log");
    expect(sanitized).toContain("token=%5BREDACTED%5D");
  });

  describe("HTTP contract and raw-body signature", () => {
    let app: NestExpressApplication;
    let baseUrl: string;

    beforeAll(async () => {
      const aiService = aiServiceMock();
      const persistence = persistenceMocks();
      const moduleRef = await Test.createTestingModule({
        controllers: [MessengerController],
        providers: [
          MessengerService,
          { provide: ConfigService, useValue: config() },
          { provide: AiService, useValue: aiService },
          {
            provide: MessengerConversationService,
            useValue: persistence.conversations,
          },
          {
            provide: MessengerAccountLinkService,
            useValue: persistence.links,
          },
          {
            provide: MessengerHandoffService,
            useValue: { canAiRespond: jest.fn().mockResolvedValue(false) },
          },
        ],
      }).compile();

      app = moduleRef.createNestApplication<NestExpressApplication>({
        rawBody: true,
      });
      app.setGlobalPrefix("api");
      app.useBodyParser("json", { limit: "1mb" });
      app.useBodyParser("urlencoded", { extended: true, limit: "1mb" });
      await app.listen(0, "127.0.0.1");
      const address = app.getHttpServer().address() as {
        address: string;
        port: number;
      };
      baseUrl = `http://127.0.0.1:${address.port}`;
    });

    afterAll(async () => {
      await app.close();
    });

    it("returns the exact challenge when mode and token are valid", async () => {
      const response = await fetch(
        `${baseUrl}/api/webhooks/meta/messenger?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=challenge-123`,
      );

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("challenge-123");
    });

    it("rejects an invalid verification token", async () => {
      const response = await fetch(
        `${baseUrl}/api/webhooks/meta/messenger?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x`,
      );

      expect(response.status).toBe(403);
    });

    it("rejects an invalid verification mode", async () => {
      const response = await fetch(
        `${baseUrl}/api/webhooks/meta/messenger?hub.mode=unsubscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=x`,
      );

      expect(response.status).toBe(403);
    });

    it("accepts a signature computed from the exact raw bytes", async () => {
      const rawBody = Buffer.from(
        '{\n  "object": "page", "entry": []\n}',
        "utf8",
      );
      const response = await fetch(`${baseUrl}/api/webhooks/meta/messenger`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Hub-Signature-256": signature(rawBody),
        },
        body: rawBody,
      });

      expect(response.status).toBe(200);
      expect(await response.text()).toBe("EVENT_RECEIVED");
    });

    it("rejects a signature that does not match the raw bytes", async () => {
      const rawBody = Buffer.from(JSON.stringify(pagePayload([])));
      const response = await fetch(`${baseUrl}/api/webhooks/meta/messenger`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Hub-Signature-256": signature(Buffer.from("different")),
        },
        body: rawBody,
      });

      expect(response.status).toBe(403);
    });

    it("safely acknowledges a signed malformed payload", async () => {
      const rawBody = Buffer.from("{}", "utf8");
      const response = await fetch(`${baseUrl}/api/webhooks/meta/messenger`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Hub-Signature-256": signature(rawBody),
        },
        body: rawBody,
      });

      expect(response.status).toBe(200);
    });
  });

  describe("event handling", () => {
    let service: MessengerService;

    beforeEach(() => {
      service = createMessengerService();
    });

    it("extracts PSID, page id, MID, text, and timestamp", () => {
      expect(
        service.extractTextMessages(pagePayload([textEvent("mid-1")])),
      ).toEqual([
        {
          senderPsid: "user-1",
          recipientPageId: "page-1",
          mid: "mid-1",
          text: "hello",
          timestamp: 1_700_000_000_000,
        },
      ]);
    });

    it("ignores echoes and events sent by the configured Page", () => {
      const echo = textEvent("mid-echo", "hello", {
        message: { mid: "mid-echo", text: "hello", is_echo: true },
      });
      const fromPage = textEvent("mid-page", "hello", {
        sender: { id: "page-1" },
      });

      expect(
        service.extractTextMessages(pagePayload([echo, fromPage])),
      ).toEqual([]);
    });

    it("ignores delivery, read, attachment-only, and unsupported events", () => {
      const events = [
        { sender: { id: "user-1" }, delivery: { mids: ["mid-1"] } },
        { sender: { id: "user-1" }, read: { watermark: 123 } },
        {
          sender: { id: "user-1" },
          recipient: { id: "page-1" },
          message: { mid: "attachment-1", attachments: [{ type: "image" }] },
        },
        { sender: { id: "user-1" }, postback: { payload: "BUTTON" } },
      ];

      expect(service.extractTextMessages(pagePayload(events))).toEqual([]);
    });

    it("normalizes every entry and leaves MID dedupe to persistent storage", () => {
      const payload = {
        object: "page",
        entry: [
          { messaging: [textEvent("mid-a"), textEvent("mid-b", "second")] },
          { messaging: [textEvent("mid-c", "third"), textEvent("mid-a")] },
        ],
      };

      expect(
        service.extractTextMessages(payload).map((item) => item.mid),
      ).toEqual(["mid-a", "mid-b", "mid-c", "mid-a"]);
      expect(
        service.extractTextMessages(pagePayload([textEvent("mid-a")])),
      ).toEqual([expect.objectContaining({ mid: "mid-a" })]);
    });

    it("parses supported Ice Breaker and Persistent Menu postbacks", () => {
      const messages = service.extractInboundMessages(
        pagePayload([
          postbackEvent(MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS),
          postbackEvent(
            MESSENGER_STARTER_PAYLOADS.MY_ORDERS,
            1_700_000_000_001,
          ),
          postbackEvent(
            MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP,
            1_700_000_000_002,
          ),
          postbackEvent(
            MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT,
            1_700_000_000_003,
          ),
          {
            sender: { id: "user-1" },
            recipient: { id: "page-1" },
            timestamp: 1_700_000_000_004,
            postback: { payload: "UNKNOWN_PAYLOAD" },
          },
        ]),
      );

      expect(messages).toHaveLength(4);
      expect(messages.map((message) => message.starterIntent)).toEqual([
        "SEARCH_PRODUCTS",
        "MY_ORDERS",
        "PAYMENT_HELP",
        "HUMAN_SUPPORT",
      ]);
      expect(
        messages.every((message) => message.mid.startsWith("postback:")),
      ).toBe(true);
      expect(messages.map((message) => message.text)).not.toContain(
        MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
      );
    });

    it("keeps Send API failures outside the webhook acknowledgement path", async () => {
      service = createMessengerService({
        META_MESSENGER_TEST_REPLY_ENABLED: "true",
      });
      jest
        .spyOn(service, "sendTextMessage")
        .mockRejectedValue(new Error("provider unavailable"));
      const payload = pagePayload([textEvent("mid-failure")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      expect(() =>
        service.acceptWebhook(rawBody, signature(rawBody), payload),
      ).not.toThrow();
      await flushImmediate();
      await flushImmediate();

      expect(service.sendTextMessage).toHaveBeenCalledWith(
        "user-1",
        "CodeMarket đã nhận được tin nhắn của bạn.",
      );
    });

    it("can verify and receive while the Page access token is absent", () => {
      service = createMessengerService({ META_PAGE_ACCESS_TOKEN: "" });
      const payload = pagePayload([textEvent("mid-no-page-token")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      expect(() =>
        service.verifyWebhook("subscribe", VERIFY_TOKEN),
      ).not.toThrow();
      expect(() =>
        service.acceptWebhook(rawBody, signature(rawBody), payload),
      ).not.toThrow();
    });
  });

  describe("AI integration", () => {
    it.each([
      [
        MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
        "Tôi muốn tìm source code.",
        "PRODUCT_SEARCH",
      ],
      [
        MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP,
        "Hướng dẫn tôi thanh toán trên CodeMarket.",
        "PAYMENT_GUIDE",
      ],
    ])(
      "routes the %s starter through the existing AI flow",
      async (payload, text, trustedIntent) => {
        const aiService = aiServiceMock();
        aiService.generateMessengerReply.mockResolvedValue({
          ok: true,
          text: "Phản hồi từ luồng hiện có",
          model: "gpt-5.6-luna",
        });
        const service = createMessengerService(
          { MESSENGER_AI_ENABLED: "true" },
          aiService,
        );
        const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
        const webhook = pagePayload([postbackEvent(payload)]);
        const rawBody = Buffer.from(JSON.stringify(webhook));

        service.acceptWebhook(rawBody, signature(rawBody), webhook);
        await flushDispatch();

        expect(aiService.generateMessengerReply).toHaveBeenCalledWith(
          expect.objectContaining({ text, trustedIntent }),
        );
        expect(send).toHaveBeenCalledWith(
          "user-1",
          "Phản hồi từ luồng hiện có",
        );
      },
    );

    it("starts account linking for the order starter when unlinked", async () => {
      const aiService = aiServiceMock();
      const persistence = persistenceMocks();
      (persistence.links.issue as jest.Mock).mockResolvedValue({
        url: "https://codemarket.test/account/connect-messenger?token=opaque",
        expiresAt: new Date(Date.now() + 15 * 60_000),
      });
      const service = createMessengerService(
        {
          MESSENGER_AI_ENABLED: "true",
          MESSENGER_ACCOUNT_LINKING_ENABLED: "true",
          MESSENGER_LINK_TOKEN_TTL_MINUTES: "15",
        },
        aiService,
        persistence,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const webhook = pagePayload([
        postbackEvent(MESSENGER_STARTER_PAYLOADS.MY_ORDERS),
      ]);
      const rawBody = Buffer.from(JSON.stringify(webhook));

      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      await flushDispatch();

      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
      expect(persistence.links.issue).toHaveBeenCalledWith("conversation-1");
      expect(send).toHaveBeenCalledWith(
        "user-1",
        expect.stringContaining("/account/connect-messenger?token=opaque"),
      );
    });

    it("does not run the order starter while a human owns the conversation", async () => {
      const aiService = aiServiceMock();
      const persistence = persistenceMocks();
      const handoff = {
        canAiRespond: jest.fn().mockResolvedValue(false),
        requestHumanHandoff: jest.fn(),
      };
      const service = createMessengerService(
        { MESSENGER_ACCOUNT_LINKING_ENABLED: "true" },
        aiService,
        persistence,
        handoff as never,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const webhook = pagePayload([
        postbackEvent(MESSENGER_STARTER_PAYLOADS.MY_ORDERS),
      ]);
      const rawBody = Buffer.from(JSON.stringify(webhook));

      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      await flushDispatch();

      expect(persistence.links.issue).not.toHaveBeenCalled();
      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    });

    it("routes the order starter to private lookup when linked", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: true,
        text: "Các đơn hàng gần đây của bạn",
        model: "gpt-5.6-luna",
      });
      const persistence = persistenceMocks();
      (
        persistence.conversations.getTrustedContext as jest.Mock
      ).mockResolvedValue({
        conversationId: "conversation-1",
        pageId: "page-1",
        psid: "user-1",
        linkStatus: "LINKED",
        linkedUserId: "linked-user-1",
      });
      const service = createMessengerService(
        {
          MESSENGER_AI_ENABLED: "true",
          MESSENGER_PRIVATE_TOOLS_ENABLED: "true",
        },
        aiService,
        persistence,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const webhook = pagePayload([
        postbackEvent(MESSENGER_STARTER_PAYLOADS.MY_ORDERS),
      ]);
      const rawBody = Buffer.from(JSON.stringify(webhook));

      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      await flushDispatch();

      expect(aiService.generateMessengerReply).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Tôi muốn kiểm tra các đơn hàng của mình.",
          trustedIntent: "ORDER_HISTORY",
          toolContext: expect.objectContaining({
            linked: true,
            linkedUserId: "linked-user-1",
          }),
        }),
      );
      expect(send).toHaveBeenCalledWith(
        "user-1",
        "Các đơn hàng gần đây của bạn",
      );
    });

    it("routes the human support starter into the handoff flow", async () => {
      const aiService = aiServiceMock();
      const handoff = {
        canAiRespond: jest.fn().mockResolvedValue(true),
        requestHumanHandoff: jest.fn().mockResolvedValue({
          status: "HUMAN_REQUIRED",
          handoffVersion: 1,
        }),
      };
      const service = createMessengerService(
        { MESSENGER_HUMAN_HANDOFF_ENABLED: "true" },
        aiService,
        persistenceMocks(),
        handoff as never,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const webhook = pagePayload([
        postbackEvent(MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT),
      ]);
      const rawBody = Buffer.from(JSON.stringify(webhook));

      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      await flushDispatch();

      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
      expect(handoff.requestHumanHandoff).toHaveBeenCalledWith(
        "conversation-1",
        expect.objectContaining({
          reason: MessengerHandoffReason.CUSTOMER_REQUEST,
        }),
      );
      expect(send).toHaveBeenCalledWith("user-1", HANDOFF_CONFIRMATION);
    });

    it("deduplicates retried postback events before running the action", async () => {
      const persistence = persistenceMocks();
      (persistence.links.issue as jest.Mock).mockResolvedValue({
        url: "https://codemarket.test/account/connect-messenger?token=opaque",
      });
      const service = createMessengerService(
        {
          MESSENGER_AI_ENABLED: "true",
          MESSENGER_ACCOUNT_LINKING_ENABLED: "true",
        },
        aiServiceMock(),
        persistence,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const webhook = pagePayload([
        postbackEvent(MESSENGER_STARTER_PAYLOADS.MY_ORDERS),
      ]);
      const rawBody = Buffer.from(JSON.stringify(webhook));

      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      service.acceptWebhook(rawBody, signature(rawBody), webhook);
      await flushDispatch();

      expect(persistence.links.issue).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it("calls AI with only text and sends its successful reply to the PSID", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: true,
        text: "Xin chào bạn!",
        model: "gpt-5.6-luna",
      });
      const service = createMessengerService(
        { MESSENGER_AI_ENABLED: "true" },
        aiService,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-ai", "Xin chào")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(aiService.generateMessengerReply).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Xin chào",
          conversation: { recentMessages: [] },
          toolContext: expect.objectContaining({ linked: false }),
        }),
      );
      expect(send).toHaveBeenCalledWith("user-1", "Xin chào bạn!");
    });

    it("sends the safe fallback when AI returns a failure", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: false,
        reason: "timeout",
        fallbackText: "Vui lòng thử lại sau.",
      });
      const service = createMessengerService(
        { MESSENGER_AI_ENABLED: "true" },
        aiService,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-fallback", "Hỗ trợ tôi")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(send).toHaveBeenCalledWith("user-1", "Vui lòng thử lại sau.");
    });

    it("issues a secure account link with fixed customer-facing copy", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: true,
        text: "unsafe model copy about an internal tool",
        model: "gpt-5.6-luna",
        requestedActions: ["REQUEST_ACCOUNT_LINK"],
      });
      const persistence = persistenceMocks();
      (persistence.links.issue as jest.Mock).mockResolvedValue({
        url: "https://codemarket.test/account/connect-messenger?token=opaque",
        expiresAt: new Date(Date.now() + 15 * 60_000),
      });
      const service = createMessengerService(
        {
          MESSENGER_AI_ENABLED: "true",
          MESSENGER_ACCOUNT_LINKING_ENABLED: "true",
          MESSENGER_LINK_TOKEN_TTL_MINUTES: "15",
        },
        aiService,
        persistence,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([
        textEvent("mid-account-link", "Đơn hàng của tôi đâu?"),
      ]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(persistence.links.issue).toHaveBeenCalledWith("conversation-1");
      expect(send).toHaveBeenCalledWith(
        "user-1",
        expect.stringMatching(
          new RegExp(`^${MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE}`),
        ),
      );
      const reply = (send as jest.Mock).mock.calls[0][1] as string;
      expect(reply).toContain("Liên kết tài khoản:");
      expect(reply).toContain("/account/connect-messenger?token=opaque");
      expect(reply).not.toContain("internal tool");
    });

    it("uses friendly unavailable copy when account-link issuing fails", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: true,
        text: MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
        model: "gpt-5.6-luna",
        requestedActions: ["REQUEST_ACCOUNT_LINK"],
      });
      const persistence = persistenceMocks();
      (persistence.links.issue as jest.Mock).mockRejectedValue(
        new Error("private internal detail"),
      );
      const service = createMessengerService(
        {
          MESSENGER_AI_ENABLED: "true",
          MESSENGER_ACCOUNT_LINKING_ENABLED: "true",
        },
        aiService,
        persistence,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([
        textEvent("mid-account-link-failed", "Kiểm tra đơn gần nhất"),
      ]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(send).toHaveBeenCalledWith(
        "user-1",
        MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
      );
    });

    it("does not call AI for echoes, receipts, or attachment-only events", async () => {
      const aiService = aiServiceMock();
      const service = createMessengerService(
        { MESSENGER_AI_ENABLED: "true" },
        aiService,
      );
      const events = [
        textEvent("mid-echo-ai", "hello", {
          message: { mid: "mid-echo-ai", text: "hello", is_echo: true },
        }),
        { sender: { id: "user-1" }, delivery: { mids: ["mid-delivery"] } },
        { sender: { id: "user-1" }, read: { watermark: 123 } },
        {
          sender: { id: "user-1" },
          recipient: { id: "page-1" },
          message: { mid: "mid-attachment", attachments: [{ type: "image" }] },
        },
      ];
      const payload = pagePayload(events);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
    });

    it("keeps the Phase 1 test reply and does not call AI", async () => {
      const aiService = aiServiceMock();
      const service = createMessengerService(
        {
          META_MESSENGER_TEST_REPLY_ENABLED: "true",
          MESSENGER_AI_ENABLED: "true",
        },
        aiService,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-test-precedence")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(
        "user-1",
        "CodeMarket đã nhận được tin nhắn của bạn.",
      );
    });

    it("does not call AI or send when both automated reply flags are disabled", async () => {
      const aiService = aiServiceMock();
      const service = createMessengerService({}, aiService);
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-disabled", "Xin chào")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    });

    it("does not duplicate an AI request or reply for a repeated MID", async () => {
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockResolvedValue({
        ok: true,
        text: "Một phản hồi",
        model: "gpt-5.6-luna",
      });
      const service = createMessengerService(
        { MESSENGER_AI_ENABLED: "true" },
        aiService,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-ai-duplicate", "Xin chào")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      service.acceptWebhook(rawBody, signature(rawBody), payload);
      service.acceptWebhook(rawBody, signature(rawBody), payload);
      await flushDispatch();

      expect(aiService.generateMessengerReply).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it("acknowledgement dispatch does not wait for AI completion", async () => {
      let resolveAi!: (result: AiMessengerResult) => void;
      const pendingAi = new Promise<AiMessengerResult>((resolve) => {
        resolveAi = resolve;
      });
      const aiService = aiServiceMock();
      aiService.generateMessengerReply.mockReturnValue(pendingAi);
      const service = createMessengerService(
        { MESSENGER_AI_ENABLED: "true" },
        aiService,
      );
      const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
      const payload = pagePayload([textEvent("mid-pending", "Xin chào")]);
      const rawBody = Buffer.from(JSON.stringify(payload));

      expect(
        service.acceptWebhook(rawBody, signature(rawBody), payload),
      ).toBeUndefined();
      expect(aiService.generateMessengerReply).not.toHaveBeenCalled();

      await flushImmediate();
      expect(aiService.generateMessengerReply).toHaveBeenCalledTimes(1);
      expect(send).not.toHaveBeenCalled();

      resolveAi({ ok: true, text: "Đã xong", model: "gpt-5.6-luna" });
      await flushDispatch();
      expect(send).toHaveBeenCalledWith("user-1", "Đã xong");
    });
  });

  describe("Send API", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("uses a bearer token and the configured Graph API version", async () => {
      const fetchMock = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(new Response("{}", { status: 200 }));
      const service = createMessengerService();

      await service.sendTextMessage("user-1", "test reply");

      expect(fetchMock).toHaveBeenCalledWith(
        "https://graph.facebook.com/v26.0/me/messages",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer test-page-access-token",
          }),
        }),
      );
    });

    it("throws a sanitized error on non-2xx responses", async () => {
      jest
        .spyOn(global, "fetch")
        .mockResolvedValue(
          new Response("sensitive provider detail", { status: 500 }),
        );
      const service = createMessengerService();

      await expect(
        service.sendTextMessage("user-1", "test reply"),
      ).rejects.toThrow("Meta Messenger Send API request failed");
    });
  });
});
