import {
  MaintenanceMode,
  MaintenanceScope,
  RoleName,
} from "@prisma/client";
import { ChatGateway } from "../../src/chat/chat.gateway";

describe("Maintenance mode WebSocket hardening", () => {
  const chatService = {
    getRealtimeConversation: jest.fn(),
    markRealtimeRead: jest.fn(),
  };
  const maintenanceService = {
    getStatus: jest.fn(),
  };
  const prisma = {
    conversation: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const gateway = new ChatGateway(
    chatService as any,
    {} as any,
    {} as any,
    prisma as any,
    maintenanceService as any,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    maintenanceService.getStatus.mockResolvedValue({
      enabled: true,
      active: true,
      mode: MaintenanceMode.HARD,
      configuredMode: MaintenanceMode.HARD,
      state: "ACTIVE_HARD",
      message: "Maintenance is active.",
      startsAt: null,
      endsAt: null,
      blockedScopes: [],
      nextTransitionAt: null,
    });
    (gateway as any).server = {
      to: jest.fn(() => ({ emit: jest.fn() })),
    };
    chatService.getRealtimeConversation.mockResolvedValue({
      id: "conversation-id",
    });
    chatService.markRealtimeRead.mockResolvedValue({ readAt: new Date() });
  });

  function socket(role: RoleName = RoleName.user) {
    return {
      data: {
        user: {
          id: `${role}-id`,
          email: `${role}@maintenance.test`,
          role,
        },
      },
      emit: jest.fn(),
      disconnect: jest.fn(),
      join: jest.fn(),
      to: jest.fn(() => ({ emit: jest.fn() })),
    };
  }

  it("rejects a new non-Admin socket while HARD maintenance is active", async () => {
    const client = socket();
    jest
      .spyOn(gateway as any, "authenticate")
      .mockResolvedValueOnce(client.data.user);

    await gateway.handleConnection(client as any);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith("socketError", {
      code: "MAINTENANCE_MODE",
      message: "Maintenance is active.",
      maintenance: { mode: MaintenanceMode.HARD },
    });
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it("blocks events from an existing non-Admin socket in HARD mode", async () => {
    const client = socket();

    await gateway.joinConversation(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.markRead(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.typing(client as any, {
      conversationId: "conversation-id",
      isTyping: true,
    });

    expect(chatService.getRealtimeConversation).not.toHaveBeenCalled();
    expect(chatService.markRealtimeRead).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledTimes(3);
    expect(client.emit).toHaveBeenCalledWith("socketError", {
      code: "MAINTENANCE_MODE",
      message: "Maintenance is active.",
      maintenance: { mode: MaintenanceMode.HARD },
    });
  });

  it("allows read/presence events but blocks persisted writes in READ_ONLY", async () => {
    maintenanceService.getStatus.mockResolvedValue({
      enabled: false,
      active: true,
      mode: MaintenanceMode.READ_ONLY,
      configuredMode: MaintenanceMode.READ_ONLY,
      state: "ACTIVE_READ_ONLY",
      message: "Chat read only",
      startsAt: null,
      endsAt: null,
      blockedScopes: [],
      nextTransitionAt: null,
    });
    const client = socket();

    await gateway.joinConversation(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.typing(client as any, {
      conversationId: "conversation-id",
      isTyping: true,
    });
    await gateway.markRead(client as any, {
      conversationId: "conversation-id",
    });

    expect(chatService.getRealtimeConversation).toHaveBeenCalledTimes(2);
    expect(chatService.markRealtimeRead).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith("socketError", {
      code: "MAINTENANCE_MODE",
      message: "Chat read only",
      maintenance: { mode: MaintenanceMode.READ_ONLY },
    });
  });

  it("allows CHAT reads but blocks interactive/write events in PARTIAL mode", async () => {
    maintenanceService.getStatus.mockResolvedValue({
      enabled: false,
      active: true,
      mode: MaintenanceMode.PARTIAL,
      configuredMode: MaintenanceMode.PARTIAL,
      state: "ACTIVE_PARTIAL",
      message: "Chat paused",
      startsAt: null,
      endsAt: null,
      blockedScopes: [MaintenanceScope.CHAT],
      nextTransitionAt: null,
    });
    const client = socket();
    jest
      .spyOn(gateway as any, "authenticate")
      .mockResolvedValueOnce(client.data.user);

    await gateway.handleConnection(client as any);
    expect(client.join).toHaveBeenCalledWith("user:user-id");
    expect(client.disconnect).not.toHaveBeenCalled();

    await gateway.joinConversation(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.markRead(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.typing(client as any, {
      conversationId: "conversation-id",
      isTyping: true,
    });

    expect(chatService.getRealtimeConversation).toHaveBeenCalledTimes(1);
    expect(chatService.markRealtimeRead).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith("socketError", {
      code: "MAINTENANCE_MODE",
      message: "Chat paused",
      maintenance: {
        mode: MaintenanceMode.PARTIAL,
        scope: MaintenanceScope.CHAT,
      },
    });
  });

  it("does not block chat when PARTIAL targets another scope", async () => {
    maintenanceService.getStatus.mockResolvedValue({
      enabled: false,
      active: true,
      mode: MaintenanceMode.PARTIAL,
      configuredMode: MaintenanceMode.PARTIAL,
      state: "ACTIVE_PARTIAL",
      message: null,
      startsAt: null,
      endsAt: null,
      blockedScopes: [MaintenanceScope.CHECKOUT],
      nextTransitionAt: null,
    });
    const client = socket();

    await gateway.joinConversation(client as any, {
      conversationId: "conversation-id",
    });
    await gateway.typing(client as any, {
      conversationId: "conversation-id",
      isTyping: true,
    });

    expect(chatService.getRealtimeConversation).toHaveBeenCalledTimes(2);
    expect(client.emit).not.toHaveBeenCalledWith(
      "socketError",
      expect.objectContaining({ code: "MAINTENANCE_MODE" }),
    );
  });

  it("keeps authenticated Admin sockets available", async () => {
    await expect(
      (gateway as any).assertMaintenanceAccess(
        { role: RoleName.admin },
        "CONNECT",
      ),
    ).resolves.toBeUndefined();
    expect(maintenanceService.getStatus).not.toHaveBeenCalled();
  });
});
