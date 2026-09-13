import {
  MessengerConversationStatus,
  MessengerLinkStatus,
  MessengerMessageDeliveryStatus,
  MessengerMessageDirection,
  MessengerMessageRole,
  MessengerMessageSenderType,
} from "@prisma/client";
import {
  assertSafeDemoSeedEnvironment,
  buildDemoFixtures,
  getFixtureConversationWhere,
  getFixtureUserWhere,
} from "../../scripts/seed-messenger-demo";

const developmentDatabase = {
  nodeEnv: "development",
  databaseUrl: "mysql://demo:secret@localhost:3306/codemarket",
};

describe("Messenger demo seed safety", () => {
  it("allows an explicitly development-configured local database", () => {
    expect(() =>
      assertSafeDemoSeedEnvironment(developmentDatabase),
    ).not.toThrow();
  });

  it.each([
    { ...developmentDatabase, nodeEnv: "production" },
    { ...developmentDatabase, appEnv: "production" },
    { ...developmentDatabase, environment: "prod" },
    {
      nodeEnv: "development",
      databaseUrl: "mysql://demo:secret@db.example.com/codemarket",
    },
    {
      ...developmentDatabase,
      databaseUrl: "mysql://demo:secret@localhost/codemarket_prod",
    },
    {
      ...developmentDatabase,
      databaseUrl: "mysql://demo:secret@db.onrender.com/codemarket_dev",
    },
    {
      ...developmentDatabase,
      appEnv: "development",
      databaseUrl: "mysql://demo:secret@prod-db.example.com/codemarket_dev",
    },
  ])("refuses unsafe or ambiguous environment markers", (env) => {
    expect(() => assertSafeDemoSeedEnvironment(env)).toThrow();
  });
});

describe("Messenger demo fixture plan", () => {
  const baseTime = new Date("2026-05-20T12:00:00.000Z");

  it("produces stable IDs, timestamps, status coverage, and fixture-only cleanup scopes", () => {
    const first = buildDemoFixtures(baseTime, "local-admin-id");
    const second = buildDemoFixtures(baseTime, "local-admin-id");
    expect(first).toEqual(second);
    expect(new Set(first.map(({ conversation }) => conversation.id)).size).toBe(
      24,
    );
    expect(first[0].conversation.id).toBe("demo-messenger-conversation-100001");
    expect(
      first.every(({ conversation }) => /\d{6}$/.test(conversation.id)),
    ).toBe(true);

    const countByStatus = first.reduce<Record<string, number>>(
      (counts, fixture) => {
        counts[fixture.conversation.status] =
          (counts[fixture.conversation.status] ?? 0) + 1;
        return counts;
      },
      {},
    );
    expect(
      countByStatus[MessengerConversationStatus.AI_ACTIVE],
    ).toBeGreaterThanOrEqual(2);
    expect(
      countByStatus[MessengerConversationStatus.HUMAN_REQUIRED],
    ).toBeGreaterThanOrEqual(3);
    expect(
      countByStatus[MessengerConversationStatus.HUMAN_ACTIVE],
    ).toBeGreaterThanOrEqual(2);
    expect(
      countByStatus[MessengerConversationStatus.PAUSED],
    ).toBeGreaterThanOrEqual(2);
    expect(
      countByStatus[MessengerConversationStatus.CLOSED],
    ).toBeGreaterThanOrEqual(2);

    const longHistory = first.find(({ spec }) => spec.longHistory);
    const longHistoryMessages = longHistory?.messages ?? [];
    expect(longHistoryMessages).toHaveLength(120);
    expect(
      longHistoryMessages.every(
        (message, index, messages) =>
          index === 0 ||
          message.createdAt.getTime() > messages[index - 1].createdAt.getTime(),
      ),
    ).toBe(true);
    expect(longHistory?.conversation.lastMessageAt).toEqual(
      longHistoryMessages[longHistoryMessages.length - 1]?.createdAt,
    );

    const required = first.filter(
      ({ conversation }) =>
        conversation.status === MessengerConversationStatus.HUMAN_REQUIRED,
    );
    expect(required).toHaveLength(6);
    expect(
      required.every(
        ({ conversation }) => conversation.assignedAdminId === null,
      ),
    ).toBe(true);
    expect(
      required.every(({ conversation }) => conversation.handoffRequestedAt),
    ).toBe(true);

    const active = first.filter(
      ({ conversation }) =>
        conversation.status === MessengerConversationStatus.HUMAN_ACTIVE,
    );
    expect(
      active.every(
        ({ conversation }) => conversation.assignedAdminId === "local-admin-id",
      ),
    ).toBe(true);
    expect(active.every(({ conversation }) => conversation.claimedAt)).toBe(
      true,
    );

    const linked = first.filter(
      ({ conversation }) =>
        conversation.linkStatus === MessengerLinkStatus.LINKED,
    );
    const unlinked = first.filter(
      ({ conversation }) =>
        conversation.linkStatus === MessengerLinkStatus.UNLINKED,
    );
    expect(linked.length).toBeGreaterThan(0);
    expect(unlinked.length).toBeGreaterThan(0);
    expect(linked.every(({ conversation }) => conversation.userId)).toBe(true);
    expect(
      unlinked.every(({ conversation }) => conversation.userId === null),
    ).toBe(true);

    expect(getFixtureConversationWhere()).toEqual({
      id: { startsWith: "demo-messenger-" },
      pageId: "demo-messenger-page",
    });
    expect(getFixtureUserWhere()).toEqual({
      id: {
        in: [
          "demo-messenger-user-linked",
          "demo-messenger-user-qa",
          "demo-messenger-user-long-name",
        ],
      },
      email: { endsWith: "@local.invalid" },
      username: { startsWith: "messenger-demo-" },
    });
  });

  it("uses persisted Messenger message enums and avoids fake attachment records", () => {
    const fixtures = buildDemoFixtures(baseTime, "local-admin-id");
    const messages = fixtures.flatMap(({ messages: items }) => items);
    expect(
      messages.some(
        ({ senderType }) => senderType === MessengerMessageSenderType.SYSTEM,
      ),
    ).toBe(true);
    expect(
      messages.some(
        ({ senderType }) => senderType === MessengerMessageSenderType.AI,
      ),
    ).toBe(true);
    expect(
      messages.some(
        ({ senderType }) => senderType === MessengerMessageSenderType.ADMIN,
      ),
    ).toBe(true);
    expect(
      messages.some(
        ({ senderType }) => senderType === MessengerMessageSenderType.CUSTOMER,
      ),
    ).toBe(true);
    expect(messages.every(({ type }) => type === "TEXT")).toBe(true);
    expect(
      messages.every((message) => !("messengerMessageId" in message)),
    ).toBe(true);
    expect(
      messages.every(({ direction, role, senderType, deliveryStatus }) =>
        senderType === MessengerMessageSenderType.CUSTOMER
          ? direction === MessengerMessageDirection.INBOUND &&
            role === MessengerMessageRole.USER &&
            deliveryStatus === MessengerMessageDeliveryStatus.RECEIVED
          : direction === MessengerMessageDirection.OUTBOUND &&
            role === MessengerMessageRole.ASSISTANT &&
            deliveryStatus === MessengerMessageDeliveryStatus.SENT,
      ),
    ).toBe(true);
    const longMessage = messages.find(({ text }) => (text?.length ?? 0) >= 500);
    expect(longMessage?.text.length).toBeGreaterThanOrEqual(500);
  });
});
