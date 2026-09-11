import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MessengerLinkStatus, Prisma, UserStatus } from "@prisma/client";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { getMessengerConfig } from "./messenger.config";

@Injectable()
export class MessengerAccountLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async issue(conversationId: string) {
    const config = getMessengerConfig(this.configService);
    if (!config.accountLinkingEnabled) {
      throw new ServiceUnavailableException(
        "Messenger account linking is disabled",
      );
    }
    if (!config.frontendUrl) {
      throw new ServiceUnavailableException(
        "Messenger account linking is not configured",
      );
    }
    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + config.linkTokenTtlMinutes * 60 * 1_000,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM messenger_conversations WHERE id = ${conversationId} FOR UPDATE`,
      );
      const conversation = await tx.messengerConversation.findUnique({
        where: { id: conversationId },
        select: { id: true, linkStatus: true, userId: true },
      });
      if (!conversation) throw new NotFoundException("Conversation not found");
      if (
        conversation.linkStatus === MessengerLinkStatus.LINKED &&
        conversation.userId
      ) {
        throw new ConflictException("Messenger account is already linked");
      }
      const since = new Date(
        Date.now() - config.linkTokenTtlMinutes * 60 * 1_000,
      );
      const recentIssues = await tx.messengerAccountLinkToken.count({
        where: { conversationId, createdAt: { gte: since } },
      });
      if (recentIssues >= config.linkTokenRateLimit) {
        throw new HttpException(
          "Please wait before requesting another link",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await tx.messengerAccountLinkToken.updateMany({
        where: { conversationId, consumedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.messengerAccountLinkToken.create({
        data: { conversationId, tokenHash, expiresAt },
      });
      await tx.messengerConversation.update({
        where: { id: conversationId },
        data: { linkStatus: MessengerLinkStatus.PENDING },
      });
    });
    const url = new URL("/account/connect-messenger", config.frontendUrl);
    url.searchParams.set("token", rawToken);
    return { url: url.toString(), expiresAt };
  }

  async confirm(rawToken: string, userId: string) {
    this.assertEnabled();
    const tokenHash = hashToken(rawToken.trim());
    const now = new Date();
    const tokenReference =
      await this.prisma.messengerAccountLinkToken.findUnique({
        where: { tokenHash },
        select: { conversationId: true },
      });
    if (!tokenReference) {
      throw invalidLink();
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM messenger_conversations WHERE id = ${tokenReference.conversationId} FOR UPDATE`,
      );
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM messenger_account_link_tokens WHERE token_hash = ${tokenHash} FOR UPDATE`,
      );
      const token = await tx.messengerAccountLinkToken.findUnique({
        where: { tokenHash },
        include: { conversation: true },
      });
      if (
        !token ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= now
      ) {
        throw invalidLink();
      }
      if (
        token.conversation.linkStatus === MessengerLinkStatus.LINKED &&
        token.conversation.userId &&
        token.conversation.userId !== userId
      ) {
        throw new ConflictException({
          code: "MESSENGER_LINK_CONFLICT",
          message: "Messenger này đang liên kết với tài khoản khác.",
        });
      }
      const user = await tx.user.findFirst({
        where: {
          id: userId,
          status: UserStatus.active,
          deletedAt: null,
          emailVerified: true,
        },
        select: { id: true },
      });
      if (!user) throw new BadRequestException("Tài khoản không khả dụng.");
      const consumed = await tx.messengerAccountLinkToken.updateMany({
        where: {
          id: token.id,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException({
          code: "MESSENGER_LINK_INVALID",
          message: "Liên kết không hợp lệ hoặc đã được sử dụng.",
        });
      }
      await tx.messengerConversation.update({
        where: { id: token.conversationId },
        data: {
          userId,
          linkStatus: MessengerLinkStatus.LINKED,
          linkedAt: now,
          revokedAt: null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "messenger.account_linked",
          entityType: "messenger_conversation",
          entityId: token.conversationId,
        },
      });
    });
    return { linked: true };
  }

  async listForUser(userId: string) {
    this.assertEnabled();
    const rows = await this.prisma.messengerConversation.findMany({
      where: { userId, linkStatus: MessengerLinkStatus.LINKED },
      select: { id: true, linkedAt: true, lastMessageAt: true },
      orderBy: [{ linkedAt: "desc" }, { id: "desc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      label: "Facebook Messenger",
      linkedAt: row.linkedAt,
      lastMessageAt: row.lastMessageAt,
    }));
  }

  async unlink(userId: string, conversationId: string) {
    this.assertEnabled();
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.messengerConversation.updateMany({
        where: {
          id: conversationId,
          userId,
          linkStatus: MessengerLinkStatus.LINKED,
        },
        data: {
          userId: null,
          linkStatus: MessengerLinkStatus.REVOKED,
          revokedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new NotFoundException("Không tìm thấy liên kết Messenger.");
      }
      await tx.messengerAccountLinkToken.updateMany({
        where: { conversationId, consumedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "messenger.account_unlinked",
          entityType: "messenger_conversation",
          entityId: conversationId,
        },
      });
    });
    return { unlinked: true };
  }

  private assertEnabled() {
    if (!getMessengerConfig(this.configService).accountLinkingEnabled) {
      throw new ServiceUnavailableException(
        "Messenger account linking is disabled",
      );
    }
  }
}

function hashToken(rawToken: string) {
  return createHash("sha256").update(rawToken).digest("hex");
}

function invalidLink() {
  return new BadRequestException({
    code: "MESSENGER_LINK_INVALID",
    message: "Liên kết không hợp lệ hoặc đã hết hạn.",
  });
}
