import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  MessengerLinkStatus,
  MessengerConversationStatus,
  MessengerMessageDeliveryStatus,
  MessengerMessageDirection,
  MessengerMessageRole,
  MessengerMessageSenderType,
  Prisma,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { getMessengerConfig } from "./messenger.config";
import type {
  MessengerConversationContext,
  RecordedInboundMessage,
  TrustedMessengerContext,
} from "./messenger-context.types";
import type { MessengerTextMessage } from "./types/messenger.types";

@Injectable()
export class MessengerConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async recordInbound(
    message: MessengerTextMessage,
  ): Promise<RecordedInboundMessage> {
    const suppliedTimestamp = message.timestamp
      ? new Date(message.timestamp)
      : undefined;
    const occurredAt =
      suppliedTimestamp && !Number.isNaN(suppliedTimestamp.getTime())
        ? suppliedTimestamp
        : new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        let conversation = await tx.messengerConversation.upsert({
          where: {
            pageId_psid: {
              pageId: message.recipientPageId,
              psid: message.senderPsid,
            },
          },
          create: {
            pageId: message.recipientPageId,
            psid: message.senderPsid,
            lastMessageAt: occurredAt,
          },
          update: { lastMessageAt: occurredAt },
        });
        if (conversation.status === MessengerConversationStatus.CLOSED) {
          conversation = await tx.messengerConversation.update({
            where: { id: conversation.id },
            data: {
              status: MessengerConversationStatus.AI_ACTIVE,
              assignedAdminId: null,
              claimedAt: null,
              humanEndedAt: null,
            },
          });
          await tx.auditLog.create({
            data: {
              action: "messenger.conversation_reopened",
              entityType: "messenger_conversation",
              entityId: conversation.id,
            },
          });
        }
        const persisted = await tx.messengerMessage.create({
          data: {
            conversationId: conversation.id,
            pageId: message.recipientPageId,
            messengerMessageId: message.mid,
            direction: MessengerMessageDirection.INBOUND,
            role: MessengerMessageRole.USER,
            senderType: MessengerMessageSenderType.CUSTOMER,
            deliveryStatus: MessengerMessageDeliveryStatus.RECEIVED,
            text: message.text,
            occurredAt,
          },
        });
        return {
          duplicate: false,
          messageId: persisted.id,
          context: this.toTrustedContext(conversation),
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return { duplicate: true };
      }
      throw error;
    }
  }

  async getTrustedContext(
    conversationId: string,
  ): Promise<TrustedMessengerContext | undefined> {
    const conversation = await this.prisma.messengerConversation.findUnique({
      where: { id: conversationId },
      include: {
        user: {
          select: {
            id: true,
            status: true,
            deletedAt: true,
            emailVerified: true,
          },
        },
      },
    });
    if (!conversation) return undefined;
    const linked =
      conversation.linkStatus === MessengerLinkStatus.LINKED &&
      conversation.user?.status === UserStatus.active &&
      conversation.user.emailVerified &&
      !conversation.user.deletedAt;
    return {
      conversationId: conversation.id,
      pageId: conversation.pageId,
      psid: conversation.psid,
      linkStatus: conversation.linkStatus,
      ...(linked ? { linkedUserId: conversation.user!.id } : {}),
    };
  }

  async buildContext(
    conversationId: string,
    currentMessageId: string,
  ): Promise<MessengerConversationContext> {
    const config = getMessengerConfig(this.configService);
    if (!config.memoryEnabled) return { recentMessages: [] };
    const conversation = await this.prisma.messengerConversation.findUnique({
      where: { id: conversationId },
      select: { summary: true },
    });
    const messages = await this.prisma.messengerMessage.findMany({
      where: {
        conversationId,
        id: { not: currentMessageId },
        deliveryStatus: {
          in: [
            MessengerMessageDeliveryStatus.RECEIVED,
            MessengerMessageDeliveryStatus.SENT,
          ],
        },
        text: { not: null },
      },
      select: { role: true, text: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: config.contextRecentMessages,
    });
    const budgeted = budgetContext(
      conversation?.summary ?? undefined,
      messages.reverse().map((item) => ({
        role:
          item.role === MessengerMessageRole.USER
            ? ("user" as const)
            : ("assistant" as const),
        content: item.text!,
      })),
      config.contextMaxChars,
    );
    return budgeted;
  }

  async createOutbound(
    conversationId: string,
    pageId: string,
    text: string,
    senderType: MessengerMessageSenderType = MessengerMessageSenderType.AI,
  ) {
    return this.prisma.messengerMessage.create({
      data: {
        conversationId,
        pageId,
        direction: MessengerMessageDirection.OUTBOUND,
        role: MessengerMessageRole.ASSISTANT,
        senderType,
        deliveryStatus: MessengerMessageDeliveryStatus.PENDING,
        text,
      },
      select: { id: true },
    });
  }

  async markOutboundSent(id: string, messengerMessageId?: string) {
    await this.prisma.messengerMessage.update({
      where: { id },
      data: {
        deliveryStatus: MessengerMessageDeliveryStatus.SENT,
        ...(messengerMessageId ? { messengerMessageId } : {}),
      },
    });
  }

  async markOutboundFailed(id: string) {
    await this.prisma.messengerMessage.update({
      where: { id },
      data: { deliveryStatus: MessengerMessageDeliveryStatus.FAILED },
    });
  }

  async prepareSummary(conversationId: string) {
    const config = getMessengerConfig(this.configService);
    if (!config.memoryEnabled) return undefined;
    const conversation = await this.prisma.messengerConversation.findUnique({
      where: { id: conversationId },
      select: {
        summary: true,
        summaryRevision: true,
        summaryThroughMessageId: true,
      },
    });
    if (!conversation) return undefined;
    const summaryMarker = conversation.summaryThroughMessageId
      ? await this.prisma.messengerMessage.findFirst({
          where: {
            id: conversation.summaryThroughMessageId,
            conversationId,
          },
          select: { id: true, createdAt: true },
        })
      : undefined;
    const messages = await this.prisma.messengerMessage.findMany({
      where: {
        conversationId,
        deliveryStatus: {
          in: [
            MessengerMessageDeliveryStatus.RECEIVED,
            MessengerMessageDeliveryStatus.SENT,
          ],
        },
        ...(summaryMarker
          ? {
              OR: [
                { createdAt: { gt: summaryMarker.createdAt } },
                {
                  createdAt: summaryMarker.createdAt,
                  id: { gt: summaryMarker.id },
                },
              ],
            }
          : {}),
      },
      select: { id: true, role: true, text: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: config.summaryTriggerMessages,
    });
    if (messages.length < config.summaryTriggerMessages) return undefined;
    return {
      previousSummary: conversation.summary ?? undefined,
      revision: conversation.summaryRevision,
      throughMessageId: messages[messages.length - 1].id,
      messages: messages.map((item) => ({
        role:
          item.role === MessengerMessageRole.USER
            ? ("user" as const)
            : ("assistant" as const),
        content: item.text ?? "",
      })),
    };
  }

  async applySummary(
    conversationId: string,
    revision: number,
    throughMessageId: string,
    summary: string,
  ) {
    const result = await this.prisma.messengerConversation.updateMany({
      where: { id: conversationId, summaryRevision: revision },
      data: {
        summary,
        summaryUpdatedAt: new Date(),
        summaryThroughMessageId: throughMessageId,
        summaryRevision: { increment: 1 },
      },
    });
    return result.count === 1;
  }

  private toTrustedContext(conversation: {
    id: string;
    pageId: string;
    psid: string;
    userId: string | null;
    linkStatus: MessengerLinkStatus;
  }): TrustedMessengerContext {
    return {
      conversationId: conversation.id,
      pageId: conversation.pageId,
      psid: conversation.psid,
      linkStatus: conversation.linkStatus,
      ...(conversation.linkStatus === MessengerLinkStatus.LINKED &&
      conversation.userId
        ? { linkedUserId: conversation.userId }
        : {}),
    };
  }
}

function budgetContext(
  summary: string | undefined,
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>,
  maximum: number,
): MessengerConversationContext {
  let remaining = maximum;
  const safeSummary = summary?.slice(0, remaining);
  remaining -= safeSummary?.length ?? 0;
  const selected: typeof recentMessages = [];
  for (const message of [...recentMessages].reverse()) {
    if (remaining <= 0) break;
    const content = message.content.slice(-remaining);
    selected.unshift({ ...message, content });
    remaining -= content.length;
  }
  return {
    ...(safeSummary ? { summary: safeSummary } : {}),
    recentMessages: selected,
  };
}
