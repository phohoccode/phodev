import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { UserStatus } from "@prisma/client";
import { Server, Socket } from "socket.io";
import { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { PrismaService } from "../prisma/prisma.service";
import { ChatService } from "./chat.service";
import { Logger } from "@nestjs/common";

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

  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]));
}

@WebSocketGateway({
  namespace: "chat",
  cors: {
    origin: parseAllowedOrigins(),
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server: Server;

  private readonly onlineUsers = new Map<string, number>();
  private readonly rateLimits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly chatService: ChatService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  emitMessageRevoked(payload: {
    conversationId: string;
    messageId: string;
    revokedAt?: Date | string | null;
    revokedBy?: string | null;
    isLatestMessage?: boolean;
  }) {
    this.server.to(this.conversationRoom(payload.conversationId)).emit(
      "message:revoked",
      {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        revokedAt: payload.revokedAt,
        revokedBy: payload.revokedBy,
        isLatestMessage: payload.isLatestMessage,
      },
    );
  }

  emitMessageCreated(message: {
    conversationId: string;
    buyerId: string;
    sellerUserId?: string;
    senderId: string;
  }) {
    this.server
      .to(this.conversationRoom(message.conversationId))
      .emit("message:new", { message });
    this.server.to(this.userRoom(message.buyerId)).emit("unreadUpdated");
    if (message.sellerUserId) {
      this.server.to(this.userRoom(message.sellerUserId)).emit("unreadUpdated");
    }
  }

  emitMessagePinned(payload: {
    conversationId: string;
    messageId: string;
    pinnedAt?: Date | string | null;
    pinnedBy?: string | null;
  }) {
    this.server.to(this.conversationRoom(payload.conversationId)).emit(
      "message:pinned",
      {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        pinnedAt: payload.pinnedAt,
        pinnedBy: payload.pinnedBy,
      },
    );
  }

  emitMessageUnpinned(payload: {
    conversationId: string;
    messageId: string;
    unpinnedBy?: string | null;
  }) {
    this.server.to(this.conversationRoom(payload.conversationId)).emit(
      "message:unpinned",
      {
        conversationId: payload.conversationId,
        messageId: payload.messageId,
        unpinnedBy: payload.unpinnedBy,
      },
    );
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const user = await this.authenticate(client);
      client.data.user = user;
      client.join(this.userRoom(user.id));

      const count = (this.onlineUsers.get(user.id) ?? 0) + 1;
      this.onlineUsers.set(user.id, count);

      this.server.emit("online", { userId: user.id });
    } catch {
      client.emit("socketError", {
        message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
      });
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
    this.server.emit("offline", {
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

  @SubscribeMessage("sendMessage")
  async sendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string; text?: string },
  ) {
    const user = this.requireSocketUser(client);

    try {
      this.assertSocketLimit(user.id, "sendMessage", 20, 60000);
      client.emit("socketError", {
        message:
          "Vui lòng gửi tin nhắn qua API để đồng bộ bảo mật và upload.",
      });
    } catch (error) {
      this.emitError(client, error);
    }
  }

  @SubscribeMessage("markRead")
  async markRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const user = this.requireSocketUser(client);
    const conversationId = String(payload?.conversationId ?? "");

    try {
      this.assertSocketLimit(user.id, "markRead", 60, 60000);
      const result = await this.chatService.markRealtimeRead(user.id, {
        conversationId,
      });
      this.server.to(this.conversationRoom(conversationId)).emit(
        "message:read",
        {
          conversationId,
          readerId: user.id,
          readAt: result.readAt,
        },
      );
      this.server
        .to(this.conversationRoom(conversationId))
        .emit("messagesRead", {
          conversationId,
          userId: user.id,
          markedCount: result.markedCount,
          conversation: result.conversation,
        });
      this.server.to(this.userRoom(user.id)).emit("unreadUpdated");
    } catch (error) {
      this.emitError(client, error);
    }
  }

  @SubscribeMessage("messageCreated")
  async messageCreated(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { conversationId?: string; messageId?: string },
  ) {
    const user = this.requireSocketUser(client);
    const conversationId = String(payload?.conversationId ?? "");
    const messageId = String(payload?.messageId ?? "");

    try {
      this.assertSocketLimit(user.id, "messageCreated", 40, 60000);
      const [message, conversation] = await Promise.all([
        this.chatService.getRealtimeMessage(user.id, conversationId, messageId),
        this.chatService.getRealtimeConversation(user.id, conversationId),
      ]);
      this.logger.debug(
        `message.emit conversationId=${message.conversationId} senderId=${message.senderId} receiverId=${message.receiverId}`,
      );
      this.server
        .to(this.conversationRoom(conversationId))
        .emit("message:new", { message });
      this.server.to(this.userRoom(conversation.buyerId)).emit("unreadUpdated");
      this.server
        .to(this.userRoom(conversation.seller.userId))
        .emit("unreadUpdated");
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

  private assertSocketLimit(
    userId: string,
    action: string,
    limit: number,
    ttlMs: number,
  ) {
    const key = `${userId}:${action}`;
    const now = Date.now();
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

  private emitError(client: Socket, error: unknown) {
    const message =
      error instanceof Error ? error.message : "Không thể xử lý realtime chat.";
    client.emit("socketError", { message });
  }
}
