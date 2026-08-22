import { RoleName } from "@prisma/client";
import { ChatGateway } from "../../src/chat/chat.gateway";

describe("Maintenance mode WebSocket hardening", () => {
  const chatService = {
    getRealtimeConversation: jest.fn(),
    markRealtimeRead: jest.fn(),
  };
  const maintenanceService = {
    getStatus: jest.fn(),
  };
  const gateway = new ChatGateway(
    chatService as any,
    {} as any,
    {} as any,
    {} as any,
    maintenanceService as any,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    maintenanceService.getStatus.mockResolvedValue({
      enabled: true,
      message: "Hệ thống đang bảo trì.",
      startsAt: null,
      endsAt: null,
    });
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

  it("rejects a new non-Admin socket while maintenance is enabled", async () => {
    const client = socket();
    jest
      .spyOn(gateway as any, "authenticate")
      .mockResolvedValueOnce(client.data.user);

    await gateway.handleConnection(client as any);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).toHaveBeenCalledWith("socketError", {
      code: "MAINTENANCE_MODE",
      message: "Hệ thống đang bảo trì.",
    });
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it("blocks events from an existing non-Admin socket", async () => {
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
      message: "Hệ thống đang bảo trì.",
    });
  });

  it("keeps authenticated Admin sockets available", async () => {
    await expect(
      (gateway as any).assertMaintenanceAccess({ role: RoleName.admin }),
    ).resolves.toBeUndefined();
    expect(maintenanceService.getStatus).not.toHaveBeenCalled();
  });
});
