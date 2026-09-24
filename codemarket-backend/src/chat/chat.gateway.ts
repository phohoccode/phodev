import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import {
  MaintenanceMode,
  MaintenanceScope,
  RoleName,
  UserStatus,
} from "@prisma/client";
import { Server, Socket } from "socket.io";
import { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { PrismaService } from "../prisma/prisma.service";
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_READ_ONLY_MESSAGE,
  DEFAULT_SCOPE_MESSAGES,
} from "../maintenance/maintenance.constants";
import { MaintenanceModeException } from "../maintenance/maintenance-mode.exception";
import { MaintenanceService } from "../maintenance/maintenance.service";
import { UserNotificationRealtimeService } from "../notifications/user-notification-realtime.service";
import { ChatService } from "./chat.service";
import { HttpException, HttpStatus, Logger, Optional } from "@nestjs/common";
import { translateErrorMessage } from "../common/i18n/error-message.util";

type AuthenticatedSocket = Socket & {
  data: {
    user?: {
      id: string;
      email: string;
      role: string;
    };
  };
};

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://phodev.xyz",
  "https://www.phodev.xyz",
];

function parseAllowedOrigins() {
  const configured = [
    process.env.ALLOWED_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.FRONTEND_URL,
  ]
    .filter(Boolean)
    .flatMap((value) =>
      String(value)
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean),
    );

  if (configured.length > 0) {
    return Array.from(new Set(configured));
  }

  return process.env.NODE_ENV === "production" ? [] : DEFAULT_ALLOWED_ORIGINS;
}

@WebSocketGateway({
  namespace: "chat",
  cors: {
    origin: parseAllowedOrigins(),
    credentials: true,
  },
})
export class ChatGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit
{
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  private readonly onlineUsers = new Map<string, number>();
  private readonly rateLimits = new Map<
    string,
    { count: number; resetAt: number }
  >();
  private lastRateLimitCleanupAt = 0;

  constructor(
    private readonly chatService: ChatService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly maintenanceService: MaintenanceService,
    @Optional()
    private readonly userNotificationRealtime?: UserNotificationRealtimeService,
  ) {}

  afterInit(server: Server) {
    this.userNotificationRealtime?.attachServer(server);
  }

  emitMessageRevoked(payload: {
    conversationId: string;
    messageId: string;
    revokedAt?: Date | string | null;
    revokedBy?: string | null;
    isLatestMessage?: boolean;
  }) {
    this.server
      .to(this.conversationRoom(payload.conversationId))
      .emit("message:revoked", {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        revokedAt: payload.revokedAt,
        revokedBy: payload.revokedBy,
        isLatestMessage: payload.isLatestMessage,
      });

    if (payload.isLatestMessage) {
      void this.emitConversationUpdatedToParticipants(payload.conversationId);
    }
  }

  async emitMessageCreated(message: {
    conversationId: string;
    buyerId: string;
    sellerUserId?: string;
    senderId: string;
  }) {
    this.server
      .to(this.conversationRoom(message.conversationId))
      .emit("message:new", { message });

    await this.emitConversationUpdatedForUser(
      message.buyerId,
      message.conversationId,
    );
    if (message.sellerUserId) {
      await this.emitConversationUpdatedForUser(
        message.sellerUserId,
        message.conversationId,
      );
    }
  }

  emitMessagePinned(payload: {
    conversationId: string;
    messageId: string;
    pinnedAt?: Date | string | null;
    pinnedBy?: string | null;
  }) {
    this.server
      .to(this.conversationRoom(payload.conversationId))
      .emit("message:pinned", {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        pinnedAt: payload.pinnedAt,
        pinnedBy: payload.pinnedBy,
      });
  }

  emitMessageUnpinned(payload: {
    conversationId: string;
    messageId: string;
    unpinnedBy?: string | null;
  }) {
    this.server
      .to(this.conversationRoom(payload.conversationId))
      .emit("message:unpinned", {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        unpinnedBy: payload.unpinnedBy,
      });
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const user = await this.authenticate(client);
      await this.assertMaintenanceAccess(user, "CONNECT");
      client.data.user = user;
      client.join(this.userRoom(user.id));

      const count = (this.onlineUsers.get(user.id) ?? 0) + 1;
      this.onlineUsers.set(user.id, count);

      void this.emitPresenceToRelatedUsers(user.id, "online", {
        userId: user.id,
      });
    } catch (error) {
      this.emitError(
        client,
        error instanceof MaintenanceModeException
          ? error
          : new Error("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."),
      );
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data.user?.id;
    if (!userId) return;

    const count = Math.max((this.onlineUsers.get(userId) ?? 1) - 1, 0);
    if (count > 0) {
      this.onlineUsers.set(userId, count);
      return;
    }

    this.onlineUsers.delete(userId);
    const lastSeenAt = new Date();
    void this.prisma.user
      .update({
        where: { id: userId },
        data: { lastSeenAt },
      })
      .catch(() => undefined);
    void this.emitPresenceToRelatedUsers(userId, "offline", {
      userId,
      lastSeenAt: lastSeenAt.toISOString(),
    });
  }

  @SubscribeMessage("joinConversation")
  async joinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const user = this.requireSocketUser(client);
    const conversationId = String(payload?.conversationId ?? "");

    try {
      await this.assertMaintenanceAccess(user, "READ");
      const conversation = await this.chatService.getRealtimeConversation(
        user.id,
        conversationId,
      );
      client.join(this.conversationRoom(conversationId));
      client.emit("joinedConversation", conversation);
      this.server
        .to(this.conversationRoom(conversationId))
        .emit("online", { userId: user.id });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  @SubscribeMessage("leaveConversation")
  leaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const conversationId = String(payload?.conversationId ?? "");
    if (conversationId) client.leave(this.conversationRoom(conversationId));
  }
  @SubscribeMessage("markRead")
  async markRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const user = this.requireSocketUser(client);
    const conversationId = String(payload?.conversationId ?? "");

    try {
      await this.assertMaintenanceAccess(user, "WRITE");
      this.assertSocketLimit(user.id, "markRead", 60, 60000);
      const result = await this.chatService.markRealtimeRead(user.id, {
        conversationId,
      });
      this.server
        .to(this.conversationRoom(conversationId))
        .emit("message:read", {
          conversationId,
          readerId: user.id,
          readAt: result.readAt,
        });
      await this.emitConversationUpdatedForUser(user.id, conversationId);
    } catch (error) {
      this.emitError(client, error);
    }
  }
  @SubscribeMessage("typing")
  async typing(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string; isTyping?: boolean },
  ) {
    const user = this.requireSocketUser(client);
    const conversationId = String(payload?.conversationId ?? "");

    try {
      await this.assertMaintenanceAccess(user, "INTERACTIVE");
      this.assertSocketLimit(user.id, "typing", 30, 60000);
      await this.chatService.getRealtimeConversation(user.id, conversationId);
      client.to(this.conversationRoom(conversationId)).emit("userTyping", {
        conversationId,
        userId: user.id,
        isTyping: payload?.isTyping !== false,
      });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  private async authenticate(client: Socket) {
    const token =
      this.readCookie(client.handshake.headers.cookie, "access_token") ||
      this.readBearerToken(client.handshake.headers.authorization) ||
      String(client.handshake.auth?.token ?? "");

    if (!token) throw new Error("Missing token");

    const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
      secret:
        this.configService.get<string>("JWT_ACCESS_SECRET") ??
        "change-me-access",
    });

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: {
        id: true,
        email: true,
        status: true,
        role: { select: { name: true } },
      },
    });

    if (!user || user.status === UserStatus.blocked) {
      throw new Error("Invalid user");
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role.name,
    };
  }

  private requireSocketUser(client: AuthenticatedSocket) {
    const user = client.data.user;
    if (!user) {
      client.disconnect(true);
      throw new Error("Unauthenticated socket");
    }
    return user;
  }

  private async assertMaintenanceAccess(
    user: { role: string },
    action: "CONNECT" | "READ" | "WRITE" | "INTERACTIVE",
  ) {
    if (user.role === RoleName.admin) return;

    try {
      const status = await this.maintenanceService.getStatus();
      const hardBlocked = status.mode === MaintenanceMode.HARD;
      const readOnlyBlocked =
        status.mode === MaintenanceMode.READ_ONLY && action === "WRITE";
      const partialChatBlocked =
        status.mode === MaintenanceMode.PARTIAL &&
        action !== "CONNECT" &&
        action !== "READ" &&
        status.blockedScopes.includes(MaintenanceScope.CHAT);
      if (hardBlocked || readOnlyBlocked || partialChatBlocked) {
        const scope = partialChatBlocked ? MaintenanceScope.CHAT : undefined;
        const fallbackMessage = readOnlyBlocked
          ? DEFAULT_READ_ONLY_MESSAGE
          : scope
            ? DEFAULT_SCOPE_MESSAGES[scope]
            : DEFAULT_MAINTENANCE_MESSAGE;
        throw new MaintenanceModeException(
          status.message ?? fallbackMessage,
          status.mode,
          scope,
        );
      }
    } catch (error) {
      if (error instanceof MaintenanceModeException) throw error;
      this.logger.error(
        JSON.stringify({
          event: "maintenance_socket_check_failed_open",
          reason: error instanceof Error ? error.message : "unknown error",
        }),
      );
    }
  }

  private readCookie(cookieHeader: string | undefined, name: string) {
    if (!cookieHeader) return "";
    const cookies = Object.fromEntries(
      cookieHeader.split(";").map((cookie) => {
        const [key, ...value] = cookie.trim().split("=");
        return [key, decodeURIComponent(value.join("="))];
      }),
    );
    return cookies[name] ?? "";
  }

  private readBearerToken(header?: string) {
    if (!header?.startsWith("Bearer ")) return "";
    return header.slice("Bearer ".length);
  }

  private conversationRoom(conversationId: string) {
    return `conversation:${conversationId}`;
  }

  private userRoom(userId: string) {
    return `user:${userId}`;
  }

  private async emitConversationUpdatedForUser(
    userId: string,
    conversationId: string,
  ) {
    try {
      const [conversation, unread] = await Promise.all([
        this.chatService.getConversationSnapshot(userId, conversationId),
        this.chatService.getUnreadSummary(userId),
      ]);

      this.server.to(this.userRoom(userId)).emit("conversation:updated", {
        conversation,
        ...unread,
      });
    } catch (error) {
      this.logger.warn(
        `chat.conversation_update_failed userId=${userId} conversationId=${conversationId} error=${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private async emitConversationUpdatedToParticipants(conversationId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        buyerId: true,
        seller: { select: { userId: true } },
      },
    });

    if (!conversation) return;

    await Promise.all([
      this.emitConversationUpdatedForUser(conversation.buyerId, conversationId),
      this.emitConversationUpdatedForUser(
        conversation.seller.userId,
        conversationId,
      ),
    ]);
  }

  private async emitPresenceToRelatedUsers(
    userId: string,
    event: "online" | "offline",
    payload: { userId: string; lastSeenAt?: string },
  ) {
    try {
      const conversations = await this.prisma.conversation.findMany({
        where: {
          OR: [{ buyerId: userId }, { seller: { userId } }],
        },
        select: {
          buyerId: true,
          seller: { select: { userId: true } },
        },
      });

      const recipientIds = new Set<string>();
      conversations.forEach((conversation) => {
        if (conversation.buyerId !== userId) {
          recipientIds.add(conversation.buyerId);
        }
        if (conversation.seller.userId !== userId) {
          recipientIds.add(conversation.seller.userId);
        }
      });

      recipientIds.forEach((recipientId) => {
        this.server.to(this.userRoom(recipientId)).emit(event, payload);
      });
    } catch (error) {
      this.logger.warn(
        `chat.presence_emit_failed userId=${userId} event=${event} error=${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private assertSocketLimit(
    userId: string,
    action: string,
    limit: number,
    ttlMs: number,
  ) {
    const key = `${userId}:${action}`;
    const now = Date.now();
    this.cleanupRateLimits(now);
    const current = this.rateLimits.get(key);

    if (!current || current.resetAt <= now) {
      this.rateLimits.set(key, { count: 1, resetAt: now + ttlMs });
      return;
    }

    if (current.count >= limit) {
      throw new Error(
        "Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.",
      );
    }

    current.count += 1;
    this.rateLimits.set(key, current);
  }

  private cleanupRateLimits(now = Date.now()) {
    if (now - this.lastRateLimitCleanupAt < 60000) return;
    this.lastRateLimitCleanupAt = now;

    for (const [key, value] of this.rateLimits.entries()) {
      if (value.resetAt <= now) {
        this.rateLimits.delete(key);
      }
    }
  }

  private emitError(client: Socket, error: unknown) {
    if (error instanceof MaintenanceModeException) {
      const response = error.getResponse() as {
        code: string;
        message: string;
        maintenance?: { mode?: MaintenanceMode; scope?: MaintenanceScope };
      };
      client.emit("socketError", {
        code: response.code,
        message: response.message,
        maintenance: response.maintenance,
      });
      return;
    }

    const status =
      error instanceof HttpException
        ? error.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const response =
      error instanceof HttpException ? error.getResponse() : undefined;
    const rawMessage =
      typeof response === "string"
        ? response
        : response &&
            typeof response === "object" &&
            "message" in response
          ? (response as { message: unknown }).message
          : error instanceof Error
            ? error.message
            : undefined;
    const translated = translateErrorMessage(rawMessage, status);
    const message = Array.isArray(translated)
      ? translated.join(" ")
      : translated;
    client.emit("socketError", { message });
  }
}
