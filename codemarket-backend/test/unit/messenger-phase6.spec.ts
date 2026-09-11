import { ConfigService } from "@nestjs/config";
import {
  MessengerConversationStatus,
  MessengerHandoffReason,
  MessengerMessageDeliveryStatus,
} from "@prisma/client";
import { AiService } from "../../src/ai/ai.service";
import { RequestHumanSupportTool } from "../../src/ai/tools/messenger-private-tools";
import { MessengerAccountLinkService } from "../../src/messenger/messenger-account-link.service";
import { MessengerConversationService } from "../../src/messenger/messenger-conversation.service";
import { MessengerHandoffService } from "../../src/messenger/messenger-handoff.service";
import { MessengerService } from "../../src/messenger/messenger.service";

function config(overrides: Record<string, string> = {}) {
  const values = {
    META_APP_SECRET: "secret",
    META_PAGE_ACCESS_TOKEN: "token",
    META_GRAPH_API_VERSION: "v26.0",
    MESSENGER_AI_ENABLED: "true",
    MESSENGER_HUMAN_HANDOFF_ENABLED: "true",
    MESSENGER_ADMIN_REPLY_ENABLED: "true",
    ...overrides,
  };
  return {
    get: (key: string) => values[key as keyof typeof values],
  } as ConfigService;
}

function conversation(status: MessengerConversationStatus) {
  return {
    id: "conversation-1",
    status,
    assignedAdminId: null,
    handoffVersion: 0,
    handoffReason: null,
    handoffSummary: null,
  };
}

describe("Messenger Phase 6 handoff state machine", () => {
  it("atomically changes AI_ACTIVE to HUMAN_REQUIRED and notifies after commit", async () => {
    const current = conversation(MessengerConversationStatus.AI_ACTIVE);
    const events: string[] = [];
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerConversation: {
        findUnique: jest.fn().mockResolvedValue(current),
        update: jest.fn().mockImplementation(({ data }) => {
          events.push("commit-state");
          return { ...current, ...data, handoffVersion: 1 };
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const notify = jest.fn().mockImplementation(() => {
      events.push("notify");
      return Promise.resolve({ status: "QUEUED" });
    });
    const service = new MessengerHandoffService(
      { $transaction: jest.fn((callback) => callback(tx)) } as never,
      config(),
      { getStatus: jest.fn() } as never,
      { notify } as never,
    );

    await expect(
      service.requestHumanHandoff("conversation-1", {
        reason: MessengerHandoffReason.CUSTOMER_REQUEST,
        summary: "Khách muốn gặp nhân viên.",
      }),
    ).resolves.toMatchObject({
      status: MessengerConversationStatus.HUMAN_REQUIRED,
      transitioned: true,
      handoffVersion: 1,
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(events).toEqual(["commit-state", "notify"]);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: "messenger-handoff:conversation-1:1",
      }),
    );
  });

  it("keeps duplicate handoff requests idempotent", async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerConversation: {
        findUnique: jest.fn().mockResolvedValue({
          ...conversation(MessengerConversationStatus.HUMAN_REQUIRED),
          handoffVersion: 2,
        }),
      },
    };
    const notify = jest.fn();
    const service = new MessengerHandoffService(
      { $transaction: jest.fn((callback) => callback(tx)) } as never,
      config(),
      {} as never,
      { notify } as never,
    );
    await expect(
      service.requestHumanHandoff("conversation-1", {
        reason: MessengerHandoffReason.OTHER,
      }),
    ).resolves.toMatchObject({ transitioned: false, handoffVersion: 2 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("serializes claims and rejects a second admin", async () => {
    let current = conversation(MessengerConversationStatus.HUMAN_REQUIRED);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      messengerConversation: {
        findUnique: jest.fn(() => Promise.resolve(current)),
        update: jest.fn(({ data }) => {
          current = { ...current, ...data };
          return Promise.resolve({ ...current });
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new MessengerHandoffService(
      { $transaction: jest.fn((callback) => callback(tx)) } as never,
      config(),
      {} as never,
      {} as never,
    );
    await expect(
      service.claimConversation("conversation-1", "admin-1"),
    ).resolves.toMatchObject({
      status: MessengerConversationStatus.HUMAN_ACTIVE,
      assignedAdminId: "admin-1",
    });
    await expect(
      service.claimConversation("conversation-1", "admin-2"),
    ).rejects.toMatchObject({ status: 409 });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it.each([
    MessengerConversationStatus.HUMAN_REQUIRED,
    MessengerConversationStatus.HUMAN_ACTIVE,
    MessengerConversationStatus.PAUSED,
    MessengerConversationStatus.CLOSED,
  ])("suppresses AI while conversation is %s", async (status) => {
    const service = new MessengerHandoffService(
      {
        messengerConversation: {
          findUnique: jest.fn().mockResolvedValue({ status, pageId: "page-1" }),
        },
        messengerPageSetting: { findUnique: jest.fn().mockResolvedValue(null) },
      } as never,
      config(),
      { getStatus: jest.fn().mockResolvedValue({ active: false }) } as never,
      {} as never,
    );
    await expect(service.canAiRespond("conversation-1")).resolves.toBe(false);
  });

  it("suppresses AI for a paused Page and global kill switch", async () => {
    const prisma = {
      messengerConversation: {
        findUnique: jest.fn().mockResolvedValue({
          status: MessengerConversationStatus.AI_ACTIVE,
          pageId: "page-1",
        }),
      },
      messengerPageSetting: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ aiEnabled: true, paused: true }),
      },
    };
    const maintenance = {
      getStatus: jest.fn().mockResolvedValue({ active: false }),
    };
    const paused = new MessengerHandoffService(
      prisma as never,
      config(),
      maintenance as never,
      {} as never,
    );
    await expect(paused.canAiRespond("conversation-1")).resolves.toBe(false);
    const globallyOff = new MessengerHandoffService(
      prisma as never,
      config({ MESSENGER_AI_ENABLED: "false" }),
      maintenance as never,
      {} as never,
    );
    await expect(globallyOff.canAiRespond("conversation-1")).resolves.toBe(
      false,
    );
  });

  it("requires the assigned admin and a PENDING message immediately before send", async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({ id: "conversation-1" })
      .mockResolvedValueOnce(null);
    const service = new MessengerHandoffService(
      { messengerConversation: { findFirst } } as never,
      config(),
      {} as never,
      {} as never,
    );
    await expect(
      service.canAdminSend("conversation-1", "admin-1", "message-1"),
    ).resolves.toBe(true);
    await expect(
      service.canAdminSend("conversation-1", "admin-2", "message-1"),
    ).resolves.toBe(false);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: MessengerConversationStatus.HUMAN_ACTIVE,
          assignedAdminId: "admin-1",
          messages: {
            some: expect.objectContaining({
              deliveryStatus: MessengerMessageDeliveryStatus.PENDING,
            }),
          },
        }),
      }),
    );
  });
});

describe("Messenger Phase 6 AI orchestration", () => {
  it("validates handoff arguments and never accepts assignment identifiers", async () => {
    const requestHumanHandoff = jest.fn().mockResolvedValue({
      status: MessengerConversationStatus.HUMAN_REQUIRED,
      handoffVersion: 1,
    });
    const tool = new RequestHumanSupportTool({ requestHumanHandoff } as never);
    await expect(
      tool.execute(
        {
          reason: "CUSTOMER_REQUEST",
          summary: "Khách muốn gặp người thật",
          assignedAdminId: "admin-1",
        },
        { conversationId: "conversation-1", linked: false },
      ),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: "INVALID_ARGUMENT" },
    });
    expect(requestHumanHandoff).not.toHaveBeenCalled();
  });

  it("discards an AI result when takeover happens before send", async () => {
    let resolveAi!: (value: { ok: true; text: string; model: string }) => void;
    const ai = new Promise<{ ok: true; text: string; model: string }>(
      (resolve) => {
        resolveAi = resolve;
      },
    );
    const eligibility = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const conversations = {
      recordInbound: jest.fn().mockResolvedValue({
        duplicate: false,
        messageId: "in-1",
        context: {
          conversationId: "conversation-1",
          pageId: "page-1",
          psid: "psid",
          linkStatus: "UNLINKED",
        },
      }),
      getTrustedContext: jest.fn().mockResolvedValue({
        conversationId: "conversation-1",
        pageId: "page-1",
        psid: "psid",
        linkStatus: "UNLINKED",
      }),
      buildContext: jest.fn().mockResolvedValue({ recentMessages: [] }),
      createOutbound: jest.fn(),
      prepareSummary: jest.fn(),
    };
    const service = new MessengerService(
      config(),
      {
        generateMessengerReply: jest.fn().mockReturnValue(ai),
        summarizeMessengerConversation: jest.fn(),
      } as unknown as AiService,
      conversations as unknown as MessengerConversationService,
      {} as MessengerAccountLinkService,
      { canAiRespond: eligibility } as never,
    );
    const send = jest.spyOn(service, "sendTextMessage").mockResolvedValue();
    const processing = (
      service as unknown as { processMessage(message: unknown): Promise<void> }
    ).processMessage({
      senderPsid: "psid",
      recipientPageId: "page-1",
      mid: "mid-1",
      text: "Xin chào",
    });
    await Promise.resolve();
    resolveAi({ ok: true, text: "AI reply", model: "gpt-5.6-luna" });
    await processing;
    expect(conversations.createOutbound).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("sends an assigned admin reply without exposing PSID in the API result", async () => {
    const conversations = {
      markOutboundSent: jest.fn().mockResolvedValue(undefined),
      markOutboundFailed: jest.fn().mockResolvedValue(undefined),
    };
    const handoff = {
      prepareAdminOutbound: jest.fn().mockResolvedValue({
        id: "message-1",
        text: "Phản hồi từ admin",
        deliveryStatus: "PENDING",
        messengerMessageId: null,
        duplicate: false,
        psid: "raw-psid-must-not-leak",
      }),
      canAdminSend: jest.fn().mockResolvedValue(true),
      auditMessageResult: jest.fn().mockResolvedValue(undefined),
    };
    const service = new MessengerService(
      config(),
      {} as AiService,
      conversations as unknown as MessengerConversationService,
      {} as MessengerAccountLinkService,
      handoff as never,
    );
    jest.spyOn(service, "sendTextMessage").mockResolvedValue("meta-mid-1");

    const result = await service.sendAdminMessage("conversation-1", "admin-1", {
      text: "Phản hồi từ admin",
      clientMessageId: "065c57c9-0cbb-4bbb-9a7c-b5f78009ed7f",
    });
    expect(result).not.toHaveProperty("psid");
    expect(result).toMatchObject({ deliveryStatus: "SENT" });
    expect(conversations.markOutboundSent).toHaveBeenCalledWith(
      "message-1",
      "meta-mid-1",
    );
  });

  it("returns an idempotent admin message without sending to Meta twice", async () => {
    const handoff = {
      prepareAdminOutbound: jest.fn().mockResolvedValue({
        id: "message-1",
        text: "Đã gửi",
        deliveryStatus: "SENT",
        duplicate: true,
        psid: "raw-psid-must-not-leak",
      }),
    };
    const service = new MessengerService(
      config(),
      {} as AiService,
      {} as MessengerConversationService,
      {} as MessengerAccountLinkService,
      handoff as never,
    );
    const send = jest.spyOn(service, "sendTextMessage");
    const result = await service.sendAdminMessage("conversation-1", "admin-1", {
      text: "Đã gửi",
      clientMessageId: "065c57c9-0cbb-4bbb-9a7c-b5f78009ed7f",
    });
    expect(result).not.toHaveProperty("psid");
    expect(send).not.toHaveBeenCalled();
  });
});
