import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  MessengerConversationStatus,
  MessengerHandoffReason,
  MessengerMessageDeliveryStatus,
  MessengerMessageDirection,
  MessengerMessageRole,
  MessengerMessageSenderType,
  Prisma,
} from "@prisma/client";
import { MaintenanceService } from "../maintenance/maintenance.service";
import { AdminNotificationService } from "../notifications/admin-notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { getMessengerConfig } from "./messenger.config";
import type {
  AdminMessengerConversationQueryDto,
  AdminMessengerMessageQueryDto,
} from "./dto/admin-messenger.dto";

export const HANDOFF_CONFIRMATION =
  "Yêu cầu của bạn đã được chuyển tới nhân viên hỗ trợ. Vui lòng chờ phản hồi.";

type HandoffInput = {
  reason: MessengerHandoffReason;
  summary?: string;
};

@Injectable()
export class MessengerHandoffService {
  private readonly logger = new Logger(MessengerHandoffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly maintenance: MaintenanceService,
    private readonly notifications: AdminNotificationService,
  ) {}

  async canAiRespond(conversationId: string) {
    const config = getMessengerConfig(this.configService);
    if (!config.aiEnabled) return false;
    const [conversation, maintenance] = await Promise.all([
      this.prisma.messengerConversation.findUnique({
        where: { id: conversationId },
        select: {
          status: true,
          pageId: true,
        },
      }),
      this.maintenance.getStatus(),
    ]);
    if (!conversation || maintenance.active) return false;
    const pageSetting = await this.prisma.messengerPageSetting.findUnique({
      where: { pageId: conversation.pageId },
      select: { aiEnabled: true, paused: true },
    });
    return (
      conversation.status === MessengerConversationStatus.AI_ACTIVE &&
      pageSetting?.aiEnabled !== false &&
      pageSetting?.paused !== true
    );
  }

  async requestHumanHandoff(conversationId: string, input: HandoffInput) {
    if (!getMessengerConfig(this.configService).humanHandoffEnabled) {
      throw new ServiceUnavailableException("Human handoff is disabled");
    }
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockConversation(tx, conversationId);
      const current = await tx.messengerConversation.findUnique({
        where: { id: conversationId },
        select: {
          id: true,
          status: true,
          handoffVersion: true,
          handoffReason: true,
          handoffSummary: true,
        },
      });
      if (!current) throw new NotFoundException("Conversation not found");
      if (current.status === MessengerConversationStatus.HUMAN_REQUIRED) {
        return { ...current, transitioned: false };
      }
      if (current.status !== MessengerConversationStatus.AI_ACTIVE) {
        throw new ConflictException("Conversation is not AI-active");
      }
      const updated = await tx.messengerConversation.update({
        where: { id: conversationId },
        data: {
          status: MessengerConversationStatus.HUMAN_REQUIRED,
          assignedAdminId: null,
          handoffReason: input.reason,
          handoffSummary: cleanText(input.summary, 1000),
          handoffVersion: { increment: 1 },
          handoffRequestedAt: now,
          claimedAt: null,
          firstHumanResponseAt: null,
          humanEndedAt: null,
        },
        select: {
          id: true,
          status: true,
          handoffVersion: true,
          handoffReason: true,
          handoffSummary: true,
        },
      });
      await tx.auditLog.create({
        data: {
          action: "messenger.handoff_requested",
          entityType: "messenger_conversation",
          entityId: conversationId,
          metadata: {
            reason: input.reason,
            handoffVersion: updated.handoffVersion,
          },
        },
      });
      return { ...updated, transitioned: true };
    });

    if (result.transitioned) {
      void this.notifyHandoff(result).catch((error) => {
        this.logger.error({
          event: "messenger_handoff_notification_failed",
          conversationId,
          reason: error instanceof Error ? error.constructor.name : "unknown",
        });
      });
    }
    return result;
  }

  async claimConversation(conversationId: string, adminId: string) {
    return this.transitionWithLock(
      conversationId,
      adminId,
      async (tx, current) => {
        if (
          current.status !== MessengerConversationStatus.HUMAN_REQUIRED ||
          current.assignedAdminId
        ) {
          throw new ConflictException("Conversation has already been claimed");
        }
        return tx.messengerConversation.update({
          where: { id: conversationId },
          data: {
            status: MessengerConversationStatus.HUMAN_ACTIVE,
            assignedAdminId: adminId,
            claimedAt: new Date(),
          },
          select: adminConversationSelect,
        });
      },
      "messenger.conversation_claimed",
    );
  }

  async takeOver(conversationId: string, adminId: string) {
    return this.transitionWithLock(
      conversationId,
      adminId,
      async (tx, current) => {
        if (current.status === MessengerConversationStatus.HUMAN_ACTIVE) {
          if (current.assignedAdminId === adminId)
            return this.adminConversation(tx, conversationId);
          throw new ConflictException(
            "Conversation is assigned to another admin",
          );
        }
        if (
          !(
            [
              MessengerConversationStatus.AI_ACTIVE,
              MessengerConversationStatus.PAUSED,
            ] as MessengerConversationStatus[]
          ).includes(current.status)
        ) {
          throw new ConflictException("Conversation cannot be taken over");
        }
        return tx.messengerConversation.update({
          where: { id: conversationId },
          data: {
            status: MessengerConversationStatus.HUMAN_ACTIVE,
            assignedAdminId: adminId,
            claimedAt: new Date(),
          },
          select: adminConversationSelect,
        });
      },
      "messenger.conversation_taken_over",
    );
  }

  async returnToAi(conversationId: string, adminId: string) {
    return this.transitionOwned(
      conversationId,
      adminId,
      [MessengerConversationStatus.HUMAN_ACTIVE],
      MessengerConversationStatus.AI_ACTIVE,
      {
        assignedAdmin: { disconnect: true },
        humanEndedAt: new Date(),
        handoffSummary: null,
      },
      "messenger.returned_to_ai",
    );
  }

  async pauseConversation(conversationId: string, adminId: string) {
    return this.transitionOwned(
      conversationId,
      adminId,
      [
        MessengerConversationStatus.AI_ACTIVE,
        MessengerConversationStatus.HUMAN_REQUIRED,
        MessengerConversationStatus.HUMAN_ACTIVE,
      ],
      MessengerConversationStatus.PAUSED,
      {},
      "messenger.conversation_paused",
    );
  }

  async resumeConversation(conversationId: string, adminId: string) {
    return this.transitionOwned(
      conversationId,
      adminId,
      [MessengerConversationStatus.PAUSED],
      MessengerConversationStatus.AI_ACTIVE,
      { assignedAdmin: { disconnect: true }, humanEndedAt: new Date() },
      "messenger.conversation_resumed",
    );
  }

  async closeConversation(conversationId: string, adminId: string) {
    return this.transitionOwned(
      conversationId,
      adminId,
      [
        MessengerConversationStatus.AI_ACTIVE,
        MessengerConversationStatus.HUMAN_REQUIRED,
        MessengerConversationStatus.HUMAN_ACTIVE,
        MessengerConversationStatus.PAUSED,
      ],
      MessengerConversationStatus.CLOSED,
      { humanEndedAt: new Date() },
      "messenger.conversation_closed",
    );
  }

  async prepareAdminOutbound(
    conversationId: string,
    adminId: string,
    text: string,
    clientMessageId: string,
  ) {
    if (!getMessengerConfig(this.configService).adminReplyEnabled) {
      throw new ServiceUnavailableException(
        "Admin Messenger reply is disabled",
      );
    }
    const normalized = text.trim();
    if (!normalized) throw new BadRequestException("Message text is required");

    return this.prisma.$transaction(async (tx) => {
      await this.lockConversation(tx, conversationId);
      const current = await tx.messengerConversation.findUnique({
        where: { id: conversationId },
        select: {
          id: true,
          pageId: true,
          psid: true,
          status: true,
          assignedAdminId: true,
        },
      });
      if (!current) throw new NotFoundException("Conversation not found");
      const existing = await tx.messengerMessage.findUnique({
        where: {
          conversationId_clientMessageId: { conversationId, clientMessageId },
        },
        select: {
          id: true,
          text: true,
          deliveryStatus: true,
          messengerMessageId: true,
        },
      });
      if (existing) {
        if (existing.text !== normalized) {
          throw new ConflictException("clientMessageId was already used");
        }
        return { ...existing, duplicate: true, psid: current.psid };
      }
      this.assertAssigned(current, adminId);
      const created = await tx.messengerMessage.create({
        data: {
          conversationId,
          pageId: current.pageId,
          direction: MessengerMessageDirection.OUTBOUND,
          role: MessengerMessageRole.ASSISTANT,
          senderType: MessengerMessageSenderType.ADMIN,
          deliveryStatus: MessengerMessageDeliveryStatus.PENDING,
          clientMessageId,
          text: normalized,
        },
        select: {
          id: true,
          text: true,
          deliveryStatus: true,
          messengerMessageId: true,
        },
      });
      await tx.messengerConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });
      await this.audit(
        tx,
        adminId,
        "messenger.admin_message_queued",
        conversationId,
        { clientMessageId },
      );
      return { ...created, duplicate: false, psid: current.psid };
    });
  }

  async auditMessageResult(
    conversationId: string,
    adminId: string,
    messageId: string,
    sent: boolean,
  ) {
    await this.prisma.$transaction(async (tx) => {
      if (sent) {
        await tx.messengerConversation.updateMany({
          where: { id: conversationId, firstHumanResponseAt: null },
          data: { firstHumanResponseAt: new Date() },
        });
      }
      await this.audit(
        tx,
        adminId,
        sent
          ? "messenger.admin_message_sent"
          : "messenger.admin_message_failed",
        conversationId,
        { messageId },
      );
    });
  }

  async canAdminSend(
    conversationId: string,
    adminId: string,
    messageId: string,
  ) {
    const conversation = await this.prisma.messengerConversation.findFirst({
      where: {
        id: conversationId,
        status: MessengerConversationStatus.HUMAN_ACTIVE,
        assignedAdminId: adminId,
        messages: {
          some: {
            id: messageId,
            senderType: MessengerMessageSenderType.ADMIN,
            deliveryStatus: MessengerMessageDeliveryStatus.PENDING,
          },
        },
      },
      select: { id: true },
    });
    return Boolean(conversation);
  }

  async listConversations(
    adminId: string,
    query: AdminMessengerConversationQueryDto,
  ) {
    const where: Prisma.MessengerConversationWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.pageId ? { pageId: query.pageId } : {}),
      ...(query.assignedToMe ? { assignedAdminId: adminId } : {}),
      ...(query.unassigned ? { assignedAdminId: null } : {}),
      ...(query.q
        ? {
            OR: [
              { id: { contains: query.q } },
              { user: { is: { email: { contains: query.q } } } },
              { user: { is: { fullName: { contains: query.q } } } },
              { user: { is: { username: { contains: query.q } } } },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.messengerConversation.findMany({
        where,
        select: {
          ...adminConversationSelect,
          messages: {
            orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
            take: 1,
            select: { text: true, senderType: true, createdAt: true },
          },
        },
        orderBy:
          query.status === MessengerConversationStatus.HUMAN_REQUIRED
            ? [{ handoffRequestedAt: "asc" }, { id: "asc" }]
            : [{ lastMessageAt: "desc" }, { id: "desc" }],
        skip,
        take: query.limit,
      }),
      this.prisma.messengerConversation.count({ where }),
    ]);
    return {
      items: items.map(({ messages, ...item }) => ({
        ...item,
        customerIdentifier: maskPsid(item.id),
        lastMessage: messages[0] ?? null,
        unreadCount:
          item.status === MessengerConversationStatus.HUMAN_REQUIRED ? 1 : 0,
      })),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async getConversation(
    conversationId: string,
    query: AdminMessengerMessageQueryDto,
  ) {
    const conversation = await this.prisma.messengerConversation.findUnique({
      where: { id: conversationId },
      select: adminConversationSelect,
    });
    if (!conversation) throw new NotFoundException("Conversation not found");
    let cursorDate: Date | undefined;
    if (query.before) {
      const cursor = await this.prisma.messengerMessage.findFirst({
        where: { id: query.before, conversationId },
        select: { createdAt: true },
      });
      if (!cursor) throw new BadRequestException("Invalid message cursor");
      cursorDate = cursor.createdAt;
    }
    const [messages] = await Promise.all([
      this.prisma.messengerMessage.findMany({
        where: {
          conversationId,
          ...(cursorDate && query.before
            ? {
                OR: [
                  { createdAt: { lt: cursorDate } },
                  { createdAt: cursorDate, id: { lt: query.before } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          senderType: true,
          direction: true,
          text: true,
          deliveryStatus: true,
          clientMessageId: true,
          occurredAt: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: query.limit + 1,
      }),
      this.prisma.messengerConversation.update({
        where: { id: conversationId },
        data: { adminLastReadAt: new Date() },
      }),
    ]);
    const hasMore = messages.length > query.limit;
    const page = messages.slice(0, query.limit);
    return {
      ...conversation,
      customerIdentifier: maskPsid(conversation.id),
      messages: page.reverse(),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async listPages() {
    const [settings, pages] = await Promise.all([
      this.prisma.messengerPageSetting.findMany({
        select: {
          pageId: true,
          aiEnabled: true,
          paused: true,
          pauseReason: true,
          updatedAt: true,
          updatedBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.messengerConversation.groupBy({ by: ["pageId"] }),
    ]);
    const configured = getMessengerConfig(this.configService).pageId;
    const ids = new Set([
      ...pages.map((item) => item.pageId),
      ...(configured ? [configured] : []),
    ]);
    const byId = new Map(settings.map((item) => [item.pageId, item]));
    return [...ids].map(
      (pageId) =>
        byId.get(pageId) ?? {
          pageId,
          aiEnabled: true,
          paused: false,
          pauseReason: null,
          updatedAt: null,
          updatedBy: null,
        },
    );
  }

  async setPagePaused(
    pageId: string,
    adminId: string,
    paused: boolean,
    reason?: string,
  ) {
    const setting = await this.prisma.$transaction(async (tx) => {
      const value = await tx.messengerPageSetting.upsert({
        where: { pageId },
        create: {
          pageId,
          paused,
          pauseReason: paused ? cleanText(reason, 500) : null,
          updatedById: adminId,
        },
        update: {
          paused,
          pauseReason: paused ? cleanText(reason, 500) : null,
          updatedById: adminId,
        },
        select: {
          pageId: true,
          aiEnabled: true,
          paused: true,
          pauseReason: true,
          updatedAt: true,
        },
      });
      await this.audit(
        tx,
        adminId,
        paused ? "messenger.page_ai_paused" : "messenger.page_ai_resumed",
        pageId,
        { reason: value.pauseReason },
      );
      return value;
    });
    return setting;
  }

  private async transitionOwned(
    conversationId: string,
    adminId: string,
    allowed: MessengerConversationStatus[],
    status: MessengerConversationStatus,
    data: Prisma.MessengerConversationUpdateInput,
    action: string,
  ) {
    return this.transitionWithLock(
      conversationId,
      adminId,
      async (tx, current) => {
        if (!allowed.includes(current.status))
          throw new ConflictException("Invalid conversation transition");
        if (current.assignedAdminId && current.assignedAdminId !== adminId) {
          throw new ForbiddenException(
            "Conversation is assigned to another admin",
          );
        }
        return tx.messengerConversation.update({
          where: { id: conversationId },
          data: { ...data, status },
          select: adminConversationSelect,
        });
      },
      action,
    );
  }

  private async transitionWithLock<T>(
    conversationId: string,
    adminId: string,
    transition: (
      tx: Prisma.TransactionClient,
      current: {
        status: MessengerConversationStatus;
        assignedAdminId: string | null;
      },
    ) => Promise<T>,
    action: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockConversation(tx, conversationId);
      const current = await tx.messengerConversation.findUnique({
        where: { id: conversationId },
        select: { status: true, assignedAdminId: true },
      });
      if (!current) throw new NotFoundException("Conversation not found");
      const result = await transition(tx, current);
      await this.audit(tx, adminId, action, conversationId, {
        from: current.status,
      });
      return result;
    });
  }

  private assertAssigned(
    current: {
      status: MessengerConversationStatus;
      assignedAdminId: string | null;
    },
    adminId: string,
  ) {
    if (current.status !== MessengerConversationStatus.HUMAN_ACTIVE) {
      throw new ConflictException("Conversation is not under human control");
    }
    if (current.assignedAdminId !== adminId) {
      throw new ForbiddenException("Only the assigned admin can reply");
    }
  }

  private adminConversation(tx: Prisma.TransactionClient, id: string) {
    return tx.messengerConversation.findUniqueOrThrow({
      where: { id },
      select: adminConversationSelect,
    });
  }

  private lockConversation(tx: Prisma.TransactionClient, id: string) {
    return tx.$queryRaw(
      Prisma.sql`SELECT id FROM messenger_conversations WHERE id = ${id} FOR UPDATE`,
    );
  }

  private audit(
    tx: Prisma.TransactionClient,
    actorId: string,
    action: string,
    entityId: string,
    metadata?: Record<string, unknown>,
  ) {
    return tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType: "messenger_conversation",
        entityId,
        metadata: metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }

  private notifyHandoff(result: {
    id: string;
    handoffVersion: number;
    handoffReason: MessengerHandoffReason | null;
    handoffSummary: string | null;
  }) {
    return this.notifications.notify({
      eventType: "MESSENGER_HUMAN_SUPPORT_REQUIRED",
      entityId: result.id,
      idempotencyKey: `messenger-handoff:${result.id}:${result.handoffVersion}`,
      subject: "[PHODEV] Hội thoại Messenger cần hỗ trợ",
      title: "Messenger cần nhân viên hỗ trợ",
      message: [
        `Conversation: ${result.id}`,
        `Lý do: ${result.handoffReason ?? "OTHER"}`,
        ...(result.handoffSummary ? [`Tóm tắt: ${result.handoffSummary}`] : []),
      ].join("\n"),
      actionUrl: `/admin/messenger?conversation=${encodeURIComponent(result.id)}`,
      actionLabel: "Mở hộp thư Messenger",
      metadata: {
        reason: result.handoffReason,
        handoffVersion: result.handoffVersion,
      },
    });
  }
}

const adminConversationSelect = {
  id: true,
  pageId: true,
  userId: true,
  status: true,
  linkStatus: true,
  handoffReason: true,
  handoffSummary: true,
  handoffVersion: true,
  handoffRequestedAt: true,
  claimedAt: true,
  firstHumanResponseAt: true,
  humanEndedAt: true,
  lastMessageAt: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, email: true, fullName: true, username: true } },
  assignedAdmin: { select: { id: true, email: true, fullName: true } },
} satisfies Prisma.MessengerConversationSelect;

function cleanText(value: string | undefined, maximum: number) {
  const normalized = value?.trim().replace(/\s+/g, " ");
  return normalized ? Array.from(normalized).slice(0, maximum).join("") : null;
}

function maskPsid(conversationId: string) {
  return `Messenger •••${conversationId.slice(-6)}`;
}
