import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { NestExpressApplication } from "@nestjs/platform-express";
import { createHmac } from "crypto";
import { MessengerController } from "../../src/messenger/messenger.controller";
import { MessengerService } from "../../src/messenger/messenger.service";
import { sanitizeRequestUrl } from "../../src/common/http/sanitize-request-url.util";

const APP_SECRET = "test-app-secret";
const VERIFY_TOKEN = "test-verify-token";

function config(overrides: Record<string, string> = {}) {
  return new ConfigService({
    META_APP_SECRET: APP_SECRET,
    META_WEBHOOK_VERIFY_TOKEN: VERIFY_TOKEN,
    META_PAGE_ACCESS_TOKEN: "test-page-access-token",
    META_PAGE_ID: "page-1",
    META_GRAPH_API_VERSION: "v26.0",
    META_MESSENGER_TEST_REPLY_ENABLED: "false",
    ...overrides,
  });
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

function pagePayload(events: unknown[]) {
  return {
    object: "page",
    entry: [{ id: "page-1", messaging: events }],
  };
}

function flushImmediate() {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

describe("Messenger webhook", () => {
  it("redacts the verify token from request URLs used by logging", () => {
    const sanitized = sanitizeRequestUrl(
      "/api/webhooks/meta/messenger?hub.mode=subscribe&hub.verify_token=do-not-log&hub.challenge=x",
    );

    expect(sanitized).not.toContain("do-not-log");
    expect(sanitized).toContain("hub.verify_token=%5BREDACTED%5D");
  });

  describe("HTTP contract and raw-body signature", () => {
    let app: NestExpressApplication;
    let baseUrl: string;

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [MessengerController],
        providers: [
          MessengerService,
          { provide: ConfigService, useValue: config() },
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
      service = new MessengerService(config());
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

    it("handles every entry and messaging event and deduplicates repeated MIDs", () => {
      const payload = {
        object: "page",
        entry: [
          { messaging: [textEvent("mid-a"), textEvent("mid-b", "second")] },
          { messaging: [textEvent("mid-c", "third"), textEvent("mid-a")] },
        ],
      };

      expect(
        service.extractTextMessages(payload).map((item) => item.mid),
      ).toEqual(["mid-a", "mid-b", "mid-c"]);
      expect(
        service.extractTextMessages(pagePayload([textEvent("mid-a")])),
      ).toEqual([]);
    });

    it("keeps Send API failures outside the webhook acknowledgement path", async () => {
      service = new MessengerService(
        config({ META_MESSENGER_TEST_REPLY_ENABLED: "true" }),
      );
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
      service = new MessengerService(config({ META_PAGE_ACCESS_TOKEN: "" }));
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

  describe("Send API", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("uses a bearer token and the configured Graph API version", async () => {
      const fetchMock = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(new Response("{}", { status: 200 }));
      const service = new MessengerService(config());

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
      const service = new MessengerService(config());

      await expect(
        service.sendTextMessage("user-1", "test reply"),
      ).rejects.toThrow("Meta Messenger Send API request failed");
    });
  });
});
