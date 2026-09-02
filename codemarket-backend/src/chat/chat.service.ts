import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  ConversationReportStatus,
  MessageType,
  Prisma,
  SellerStatus,
} from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { PrismaService } from "../prisma/prisma.service";
import { AdminNotificationService } from "../notifications/admin-notification.service";
import { StorageService } from "../storage/storage.service";
import { StorageCleanupService } from "../storage/storage-cleanup.service";
import { SellerApprovalService } from "../seller/seller-approval.service";
import { CreateConversationDto } from "./dto/create-conversation.dto";
import { ListConversationsQueryDto } from "./dto/list-conversations-query.dto";
import { MessageQueryDto } from "./dto/message-query.dto";
import {
  CreateQuickReplyDto,
  ReorderQuickRepliesDto,
  UpdateQuickReplyDto,
} from "./dto/quick-reply.dto";
import { ReadMessagesDto } from "./dto/read-messages.dto";
import { ReportConversationDto } from "./dto/report-conversation.dto";
import { SendMessageDto } from "./dto/send-message.dto";

const BLOCKED_CONTACT_MESSAGE =
  "Tin nhắn chứa thông tin liên hệ hoặc liên kết ngoài và không được phép gửi.";

const RECALL_WINDOW_MS = 10 * 60 * 1000;
const MAX_PINNED_MESSAGES = 3;
const MAX_QUICK_REPLIES = 50;
const MAX_CHAT_IMAGES = 10;
const CHAT_IMAGE_UPLOAD_CONCURRENCY = 4;
const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;
const CHAT_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const CHAT_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const BLOCKED_QUICK_REPLY_MESSAGE =
  "Tin nhắn mẫu chứa thông tin liên hệ hoặc liên kết ngoài và không được phép lưu.";
const REVOKED_MESSAGE_LABEL = "Tin nhắn đã bị thu hồi.";

type ConversationSide = "buyer" | "seller";
type StoredChatImage = {
  url?: string;
  bucket: string;
  key: string;
  mimeType: string;
  size: number;
};

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly adminNotificationService: AdminNotificationService,
    private readonly sellerApprovalService: SellerApprovalService,
    @Optional()
    private readonly storageCleanupService?: StorageCleanupService,
  ) {}

  async createConversation(buyerId: string, dto: CreateConversationDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, deletedAt: null },
      include: {
        seller: {
          select: {
            id: true,
            userId: true,
            shopName: true,
            slug: true,
            avatarUrl: true,
          },
        },
        images: {
          orderBy: [{ isThumbnail: "desc" }, { sortOrder: "asc" }],
          take: 1,
          select: { url: true },
        },
      },
    });

    if (!product) {
      throw new NotFoundException("Không tìm thấy sản phẩm.");
    }

    if (product.seller.userId === buyerId) {
      throw new BadRequestException("Bạn không thể nhắn tin với chính mình.");
    }

    const conversation = await this.prisma.conversation.upsert({
      where: {
        buyerId_sellerId_productId: {
          buyerId,
          sellerId: product.sellerId,
          productId: product.id,
        },
      },
      update: {},
      create: {
        buyerId,
        sellerId: product.sellerId,
        productId: product.id,
        lastMessageAt: new Date(),
      },
      include: this.conversationInclude(),
    });

    await this.audit(
      buyerId,
      "chat.conversation.created",
      "conversation",
      conversation.id,
      {
        productId: product.id,
        sellerId: product.sellerId,
      },
    );

    return this.serializeConversation(conversation, buyerId);
  }

  async listConversations(
    userId: string,
    query: ListConversationsQueryDto = {},
  ) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true, status: true },
    });
    const approvedSeller =
      seller?.status === SellerStatus.approved ? seller : null;

    const search = query.q?.trim();
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const cursor = query.cursor
      ? await this.resolveConversationCursor(
          userId,
          approvedSeller?.id,
          query.cursor,
        )
      : null;
    const cursorWhere = cursor ? this.conversationCursorWhere(cursor) : {};
    const where: Prisma.ConversationWhereInput = {
      AND: [
        {
          OR: [
            { buyerId: userId },
            ...(approvedSeller ? [{ sellerId: approvedSeller.id }] : []),
          ],
        },
        ...(search
          ? [
              {
                OR: [
                  { lastMessage: { contains: search } },
                  { product: { title: { contains: search } } },
                  { buyer: { email: { contains: search } } },
                  { buyer: { fullName: { contains: search } } },
                  { buyer: { username: { contains: search } } },
                  { seller: { shopName: { contains: search } } },
                  { seller: { user: { email: { contains: search } } } },
                  { seller: { user: { fullName: { contains: search } } } },
                  { seller: { user: { username: { contains: search } } } },
                ],
              },
            ]
          : []),
        cursorWhere,
      ],
    };

    const [conversations, total] = await Promise.all([
      this.prisma.conversation.findMany({
        where,
        include: this.conversationInclude(),
        orderBy: [
          { lastMessageAt: "desc" },
          { updatedAt: "desc" },
          { id: "desc" },
        ],
        skip: query.cursor ? 0 : (page - 1) * limit,
        take: limit + 1,
      }),
      query.cursor
        ? Promise.resolve<number | null>(null)
        : this.prisma.conversation.count({ where }),
    ]);

    const hasMore = conversations.length > limit;
    const pageItems = hasMore ? conversations.slice(0, limit) : conversations;
    const nextCursor = hasMore
      ? (pageItems[pageItems.length - 1]?.id ?? null)
      : null;
    const totalPages =
      total === null ? null : Math.max(1, Math.ceil(total / limit));

    return {
      items: pageItems.map((conversation) =>
        this.serializeConversation(conversation, userId),
      ),
      page,
      limit,
      ...(total === null
        ? {}
        : {
            total,
            totalPages,
            hasPrev: page > 1,
          }),
      hasNext: hasMore,
      hasMore,
      nextCursor,
    };
  }

  async getUnreadSummary(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true, status: true },
    });
    const approvedSeller =
      seller?.status === SellerStatus.approved ? seller : null;

    const [
      buyerUnreadConversations,
      buyerUnreadMessages,
      sellerUnreadConversations,
      sellerUnreadMessages,
    ] = await Promise.all([
      this.prisma.conversation.count({
        where: { buyerId: userId, buyerUnreadCount: { gt: 0 } },
      }),
      this.prisma.conversation.aggregate({
        where: { buyerId: userId },
        _sum: { buyerUnreadCount: true },
      }),
      approvedSeller
        ? this.prisma.conversation.count({
            where: {
              sellerId: approvedSeller.id,
              sellerUnreadCount: { gt: 0 },
            },
          })
        : Promise.resolve(0),
      approvedSeller
        ? this.prisma.conversation.aggregate({
            where: { sellerId: approvedSeller.id },
            _sum: { sellerUnreadCount: true },
          })
        : Promise.resolve({ _sum: { sellerUnreadCount: 0 } }),
    ]);

    return {
      unreadConversationsCount:
        buyerUnreadConversations + sellerUnreadConversations,
      totalUnreadCount:
        (buyerUnreadMessages._sum.buyerUnreadCount ?? 0) +
        (sellerUnreadMessages._sum.sellerUnreadCount ?? 0),
    };
  }

  async getConversationSnapshot(userId: string, conversationId: string) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      conversationId,
    );

    return this.serializeConversation(conversation, userId);
  }

  async getConversation(
    userId: string,
    conversationId: string,
    query: MessageQueryDto,
  ) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      conversationId,
    );

    const limit = query.limit ?? 30;
    const cursor = await this.resolveMessageCursor(conversationId, query);
    const page = query.page ?? 1;
    const skip = cursor ? 0 : (page - 1) * limit;
    const where: Prisma.MessageWhereInput = {
      conversationId,
      ...(cursor ? this.messageCursorWhere(cursor) : {}),
    };

    const [messages, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              fullName: true,
              username: true,
              avatarUrl: true,
              lastSeenAt: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit + 1,
      }),
      cursor
        ? Promise.resolve<number | null>(null)
        : this.prisma.message.count({ where: { conversationId } }),
    ]);
    const hasMore = messages.length > limit;
    const pageMessages = hasMore ? messages.slice(0, limit) : messages;
    const orderedMessages = pageMessages.reverse();
    const oldestMessage = orderedMessages[0];

    return {
      conversation: this.serializeConversation(conversation, userId),
      messages: orderedMessages.map((message) =>
        this.serializeMessage(message, conversation),
      ),
      page,
      limit,
      ...(total === null ? {} : this.pagination(total, page, limit)),
      hasMore,
      nextCursor: hasMore ? (oldestMessage?.id ?? null) : null,
      oldestMessageId: oldestMessage?.id ?? null,
    };
  }

  async getPinnedMessages(userId: string, conversationId: string) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      conversationId,
    );
    const messages = await this.prisma.message.findMany({
      where: { conversationId, isPinned: true },
      include: {
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [{ pinnedAt: "desc" }, { createdAt: "desc" }],
    });

    return messages.map((message) =>
      this.serializeMessage(message, conversation),
    );
  }

  async sendMessage(userId: string, dto: SendMessageDto, images: any[] = []) {
    const text = dto.text?.trim() ?? "";
    const imageFiles = images.filter(Boolean);

    if (!text && imageFiles.length === 0) {
      throw new BadRequestException("Vui lòng nhập tin nhắn hoặc chọn ảnh.");
    }

    if (text && this.containsBlockedContact(text)) {
      await this.audit(
        userId,
        "chat.message.blocked",
        "conversation",
        dto.conversationId,
        {
          reason: "contact_or_external_link",
        },
      );
      throw new BadRequestException(BLOCKED_CONTACT_MESSAGE);
    }

    this.validateImages(imageFiles);

    const conversation = await this.getAuthorizedConversation(
      userId,
      dto.conversationId,
    );
    if (conversation.isLocked) {
      throw new ForbiddenException(
        "Cuộc trò chuyện này đã bị khóa và không thể gửi tin nhắn mới.",
      );
    }
    const side = this.getConversationSide(conversation, userId);

    let storedImages: StoredChatImage[] = [];

    try {
      storedImages = await this.uploadChatImages(imageFiles, conversation.id);
    } catch (error) {
      throw error;
    }

    const primaryImage = storedImages[0];
    const messageType =
      storedImages.length > 0 ? MessageType.IMAGE : MessageType.TEXT;
    const lastMessage =
      text ||
      (storedImages.length > 1
        ? `[${storedImages.length} hình ảnh]`
        : "[Hình ảnh]");
    const imageMeta = storedImages.map((image) => ({
      url: image.url,
      bucket: image.bucket,
      key: image.key,
      mimeType: image.mimeType,
      size: image.size,
    }));

    let message;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            conversationId: conversation.id,
            senderId: userId,
            type: messageType,
            content: text || null,
            imageUrl: primaryImage?.url ?? null,
            imageBucket: primaryImage?.bucket ?? null,
            imageKey: primaryImage?.key ?? null,
            imageMimeType: primaryImage?.mimeType ?? null,
            imageSize: primaryImage?.size ?? null,
            imageMeta: imageMeta.length > 0 ? imageMeta : undefined,
            isRead: false,
          },
          include: {
            sender: {
              select: {
                id: true,
                email: true,
                fullName: true,
                username: true,
                avatarUrl: true,
                lastSeenAt: true,
              },
            },
          },
        });

        await tx.conversation.update({
          where: { id: conversation.id },
          data: {
            lastMessage,
            lastMessageAt: created.createdAt,
            buyerUnreadCount: side === "seller" ? { increment: 1 } : undefined,
            sellerUnreadCount: side === "buyer" ? { increment: 1 } : undefined,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: "chat.message.sent",
            entityType: "message",
            entityId: created.id,
            metadata: {
              conversationId: conversation.id,
              type: messageType,
              hasImage: storedImages.length > 0,
              imageCount: storedImages.length,
            },
          },
        });

        return created;
      });
    } catch (error) {
      await this.cleanupStoredImages(storedImages);
      throw error;
    }

    const serialized = this.serializeMessage(message, conversation);
    this.logger.debug(
      `message.saved conversationId=${serialized.conversationId} senderId=${serialized.senderId} receiverId=${serialized.receiverId}`,
    );

    return serialized;
  }

  async markAsRead(userId: string, dto: ReadMessagesDto) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      dto.conversationId,
    );
    const side = this.getConversationSide(conversation, userId);
    const readAt = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.message.updateMany({
        where: {
          conversationId: conversation.id,
          senderId: { not: userId },
          isRead: false,
        },
        data: { isRead: true, readAt },
      });

      await tx.conversation.update({
        where: { id: conversation.id },
        data:
          side === "buyer" ? { buyerUnreadCount: 0 } : { sellerUnreadCount: 0 },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "MESSAGE_READ",
          entityType: "conversation",
          entityId: conversation.id,
          metadata: {
            markedCount: updated.count,
            readAt: readAt.toISOString(),
          },
        },
      });

      return updated;
    });

    return {
      message: "Đã đánh dấu tin nhắn là đã đọc.",
      markedCount: result.count,
      readAt,
    };
  }

  async pinMessage(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: { include: this.conversationInclude() },
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!message) {
      throw new NotFoundException("Không tìm thấy tin nhắn.");
    }

    await this.getAuthorizedConversation(userId, message.conversationId);

    if (message.isRevoked) {
      throw new BadRequestException("Không thể ghim tin nhắn đã thu hồi.");
    }

    if (message.isPinned) {
      return this.serializeMessage(message, message.conversation);
    }

    const pinnedAt = new Date();
    const updated = await this.withSerializableRetry(() =>
      this.prisma.$transaction(
        async (tx) => {
          const current = await tx.message.findUnique({
            where: { id: message.id },
            select: { isPinned: true },
          });

          if (current?.isPinned) {
            return message;
          }

          const pinnedCount = await tx.message.count({
            where: {
              conversationId: message.conversationId,
              isPinned: true,
            },
          });

          if (pinnedCount >= MAX_PINNED_MESSAGES) {
            throw new BadRequestException(
              "Mỗi cuộc trò chuyện chỉ được ghim tối đa 3 tin nhắn.",
            );
          }

          const pinned = await tx.message.update({
            where: { id: message.id },
            data: {
              isPinned: true,
              pinnedAt,
              pinnedBy: userId,
            },
            include: {
              sender: {
                select: {
                  id: true,
                  email: true,
                  fullName: true,
                  username: true,
                  avatarUrl: true,
                },
              },
            },
          });

          await tx.auditLog.create({
            data: {
              actorId: userId,
              action: "MESSAGE_PINNED",
              entityType: "message",
              entityId: message.id,
              metadata: {
                conversationId: message.conversationId,
                pinnedAt: pinnedAt.toISOString(),
              },
            },
          });

          return pinned;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      ),
    );

    return this.serializeMessage(updated, message.conversation);
  }

  async unpinMessage(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: { include: this.conversationInclude() },
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!message) {
      throw new NotFoundException("Không tìm thấy tin nhắn.");
    }

    await this.getAuthorizedConversation(userId, message.conversationId);

    if (!message.isPinned) {
      return this.serializeMessage(message, message.conversation);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const unpinned = await tx.message.update({
        where: { id: message.id },
        data: {
          isPinned: false,
          pinnedAt: null,
          pinnedBy: null,
        },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              fullName: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "MESSAGE_UNPINNED",
          entityType: "message",
          entityId: message.id,
          metadata: {
            conversationId: message.conversationId,
          },
        },
      });

      return unpinned;
    });

    return this.serializeMessage(updated, message.conversation);
  }

  async revokeMessage(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: { include: this.conversationInclude() },
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!message) {
      throw new NotFoundException("Không tìm thấy tin nhắn.");
    }

    await this.getAuthorizedConversation(userId, message.conversationId);

    if (message.senderId !== userId) {
      throw new ForbiddenException(
        "Bạn chỉ có thể thu hồi tin nhắn của chính mình.",
      );
    }

    if (message.isRevoked) {
      throw new BadRequestException("Tin nhắn đã được thu hồi trước đó.");
    }

    if (Date.now() - message.createdAt.getTime() > RECALL_WINDOW_MS) {
      throw new BadRequestException("Tin nhắn đã quá thời gian thu hồi.");
    }

    const revokedAt = new Date();
    const recalledImages = this.storedImagesFromMessage(message);
    const updated = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.message.update({
        where: { id: message.id },
        data: {
          isRevoked: true,
          revokedAt,
          revokedBy: userId,
        },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              fullName: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      });

      const latest = await tx.message.findFirst({
        where: { conversationId: message.conversationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });

      const isLatestMessage = latest?.id === message.id;
      if (isLatestMessage) {
        await tx.conversation.update({
          where: { id: message.conversationId },
          data: { lastMessage: REVOKED_MESSAGE_LABEL },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "MESSAGE_REVOKED",
          entityType: "message",
          entityId: message.id,
          metadata: {
            conversationId: message.conversationId,
            revokedAt: revokedAt.toISOString(),
          },
        },
      });

      const reportCount = await tx.conversationReport.count({
        where: { conversationId: message.conversationId },
      });

      return {
        revoked,
        isLatestMessage,
        retainImagesForModeration: reportCount > 0,
      };
    });

    if (!updated.retainImagesForModeration && recalledImages.length > 0) {
      await this.cleanupStoredImages(
        recalledImages,
        "chat_message_recalled",
        message.id,
      );
    }

    return {
      ...this.serializeMessage(updated.revoked, message.conversation),
      isLatestMessage: updated.isLatestMessage,
    };
  }

  async reportConversation(userId: string, dto: ReportConversationDto) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      dto.conversationId,
    );

    const existingOpen = await this.prisma.conversationReport.findFirst({
      where: {
        conversationId: conversation.id,
        status: {
          in: [
            ConversationReportStatus.OPEN,
            ConversationReportStatus.PROCESSING,
          ],
        },
      },
      select: { id: true },
    });

    if (existingOpen) {
      throw new BadRequestException(
        "Cuộc trò chuyện này đã có báo cáo đang chờ xử lý.",
      );
    }

    let report;
    try {
      report = await this.prisma.$transaction(async (tx) => {
        const created = await tx.conversationReport.create({
          data: {
            conversationId: conversation.id,
            reporterId: userId,
            reason: dto.reason.trim(),
            openKey: conversation.id,
          },
          include: {
            reporter: {
              select: { id: true, email: true, fullName: true, username: true },
            },
          },
        });
        await this.adminNotificationService.conversationReported(created.id, {
          prisma: tx,
          required: true,
        });
        return created;
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new BadRequestException(
          "Cuộc trò chuyện này đã có báo cáo đang chờ xử lý.",
        );
      }
      throw error;
    }

    await this.audit(
      userId,
      "chat.conversation.reported",
      "conversation_report",
      report.id,
      {
        conversationId: conversation.id,
      },
    );

    return report;
  }

  async listQuickReplies(userId: string) {
    const seller = await this.requireSellerProfile(userId);
    const items = await this.prisma.quickReply.findMany({
      where: { sellerId: seller.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return items.map((item) => this.serializeQuickReply(item));
  }

  async createQuickReply(userId: string, dto: CreateQuickReplyDto) {
    const seller = await this.requireSellerProfile(userId);
    this.validateQuickReplyContent(dto.title, dto.content);
    const item = await this.prisma.$transaction(async (tx) => {
      // Serialize concurrent creates for the same seller so the business cap
      // cannot be bypassed by two requests observing the same count.
      await tx.$queryRaw`SELECT id FROM seller_profiles WHERE id = ${seller.id} FOR UPDATE`;
      const quickReplyCount = await tx.quickReply.count({ where: { sellerId: seller.id } });
      if (quickReplyCount >= MAX_QUICK_REPLIES) {
        throw new BadRequestException(`Mỗi người bán chỉ được tạo tối đa ${MAX_QUICK_REPLIES} tin nhắn mẫu.`);
      }
      const sortOrder = dto.sortOrder ?? quickReplyCount;
      return tx.quickReply.create({
        data: {
          sellerId: seller.id,
          title: dto.title.trim(),
          content: dto.content.trim(),
          sortOrder,
        },
      });
    });

    await this.audit(userId, "QUICK_REPLY_CREATED", "quick_reply", item.id, {
      sellerId: seller.id,
    });

    return this.serializeQuickReply(item);
  }

  async updateQuickReply(userId: string, id: string, dto: UpdateQuickReplyDto) {
    const seller = await this.requireSellerProfile(userId);
    const existing = await this.prisma.quickReply.findFirst({
      where: { id, sellerId: seller.id },
    });

    if (!existing) {
      throw new NotFoundException("Không tìm thấy tin nhắn mẫu.");
    }

    this.validateQuickReplyContent(
      dto.title ?? existing.title,
      dto.content ?? existing.content,
    );

    const item = await this.prisma.quickReply.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });

    await this.audit(userId, "QUICK_REPLY_UPDATED", "quick_reply", item.id, {
      sellerId: seller.id,
    });

    return this.serializeQuickReply(item);
  }

  async deleteQuickReply(userId: string, id: string) {
    const seller = await this.requireSellerProfile(userId);
    const existing = await this.prisma.quickReply.findFirst({
      where: { id, sellerId: seller.id },
    });

    if (!existing) {
      throw new NotFoundException("Không tìm thấy tin nhắn mẫu.");
    }

    await this.prisma.quickReply.delete({ where: { id } });
    await this.audit(userId, "QUICK_REPLY_DELETED", "quick_reply", id, {
      sellerId: seller.id,
    });

    return { message: "Đã xóa tin nhắn mẫu." };
  }

  async reorderQuickReplies(userId: string, dto: ReorderQuickRepliesDto) {
    const seller = await this.requireSellerProfile(userId);
    const uniqueIds = Array.from(new Set(dto.ids));
    if (uniqueIds.length !== dto.ids.length) {
      throw new BadRequestException("Danh sách sắp xếp không hợp lệ.");
    }

    const ownedCount = await this.prisma.quickReply.count({
      where: { sellerId: seller.id, id: { in: uniqueIds } },
    });
    if (ownedCount !== uniqueIds.length) {
      throw new ForbiddenException(
        "Bạn không có quyền sắp xếp tin nhắn mẫu này.",
      );
    }

    await this.prisma.$transaction(
      uniqueIds.map((id, index) =>
        this.prisma.quickReply.update({
          where: { id },
          data: { sortOrder: index },
        }),
      ),
    );

    const items = await this.prisma.quickReply.findMany({
      where: { sellerId: seller.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    await this.audit(userId, "QUICK_REPLY_UPDATED", "quick_reply", seller.id, {
      sellerId: seller.id,
      reorderedIds: uniqueIds,
    });

    return items.map((item) => this.serializeQuickReply(item));
  }

  async getRealtimeConversation(userId: string, conversationId: string) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      conversationId,
    );
    return this.serializeConversation(conversation, userId);
  }

  async markRealtimeRead(userId: string, dto: ReadMessagesDto) {
    return this.markAsRead(userId, dto);
  }

  async getRealtimeMessage(
    userId: string,
    conversationId: string,
    messageId: string,
  ) {
    const conversation = await this.getAuthorizedConversation(
      userId,
      conversationId,
    );
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      include: {
        sender: {
          select: {
            id: true,
            email: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!message) {
      throw new NotFoundException("Không tìm thấy tin nhắn.");
    }

    return this.serializeMessage(message, conversation);
  }

  private async resolveConversationCursor(
    userId: string,
    sellerId: string | undefined,
    cursorId: string,
  ) {
    const cursor = await this.prisma.conversation.findFirst({
      where: {
        id: cursorId,
        OR: [{ buyerId: userId }, ...(sellerId ? [{ sellerId }] : [])],
      },
      select: { id: true, lastMessageAt: true, updatedAt: true },
    });

    if (!cursor) {
      throw new BadRequestException("Mốc tải cuộc trò chuyện không hợp lệ.");
    }

    return cursor;
  }

  private conversationCursorWhere(cursor: {
    id: string;
    lastMessageAt: Date | null;
    updatedAt: Date;
  }) {
    if (!cursor.lastMessageAt) {
      return {
        OR: [
          { updatedAt: { lt: cursor.updatedAt } },
          { updatedAt: cursor.updatedAt, id: { lt: cursor.id } },
        ],
      };
    }

    return {
      OR: [
        { lastMessageAt: { lt: cursor.lastMessageAt } },
        {
          lastMessageAt: cursor.lastMessageAt,
          updatedAt: { lt: cursor.updatedAt },
        },
        {
          lastMessageAt: cursor.lastMessageAt,
          updatedAt: cursor.updatedAt,
          id: { lt: cursor.id },
        },
      ],
    };
  }

  private async resolveMessageCursor(
    conversationId: string,
    query: MessageQueryDto,
  ) {
    if (query.beforeMessageId) {
      const cursorMessage = await this.prisma.message.findFirst({
        where: { id: query.beforeMessageId, conversationId },
        select: { id: true, createdAt: true },
      });
      if (!cursorMessage) {
        throw new BadRequestException("Mốc tải tin nhắn cũ không hợp lệ.");
      }
      return cursorMessage;
    }

    if (query.beforeCreatedAt) {
      return { id: null, createdAt: new Date(query.beforeCreatedAt) };
    }

    return null;
  }

  private messageCursorWhere(cursor: { id?: string | null; createdAt: Date }) {
    if (!cursor.id) {
      return { createdAt: { lt: cursor.createdAt } };
    }

    return {
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    };
  }

  private async withSerializableRetry<T>(
    action: () => Promise<T>,
    maxAttempts = 3,
  ) {
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await action();
      } catch (error) {
        lastError = error;
        if (
          !this.isRetryableTransactionError(error) ||
          attempt === maxAttempts
        ) {
          throw error;
        }
      }
    }

    throw lastError;
  }

  private isRetryableTransactionError(error: unknown) {
    return (
      error instanceof PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2028")
    );
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof PrismaClientKnownRequestError && error.code === "P2002"
    );
  }

  private async getAuthorizedConversation(
    userId: string,
    conversationId: string,
  ) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: this.conversationInclude(),
    });

    if (!conversation) {
      throw new NotFoundException("Không tìm thấy cuộc trò chuyện.");
    }

    const isBuyer = conversation.buyerId === userId;
    const isSeller = conversation.seller.userId === userId;
    if (!isBuyer && !isSeller) {
      throw new ForbiddenException(
        "Bạn không có quyền truy cập cuộc trò chuyện này.",
      );
    }

    if (isSeller) {
      await this.sellerApprovalService.assertApproved(userId);
    }

    return conversation;
  }

  private getConversationSide(
    conversation: any,
    userId: string,
  ): ConversationSide {
    if (conversation.buyerId === userId) return "buyer";
    if (conversation.seller?.userId === userId) return "seller";
    throw new ForbiddenException(
      "Bạn không có quyền truy cập cuộc trò chuyện này.",
    );
  }

  private async requireSellerProfile(userId: string) {
    await this.sellerApprovalService.assertApproved(userId);

    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!seller) {
      throw new ForbiddenException(
        "Chỉ người bán mới được sử dụng tin nhắn mẫu.",
      );
    }

    return seller;
  }

  private conversationInclude() {
    return {
      buyer: {
        select: {
          id: true,
          email: true,
          fullName: true,
          username: true,
          avatarUrl: true,
          lastSeenAt: true,
        },
      },
      seller: {
        select: {
          id: true,
          userId: true,
          shopName: true,
          slug: true,
          avatarUrl: true,
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      },
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          price: true,
          deletedAt: true,
          images: {
            orderBy: [
              { isThumbnail: "desc" as const },
              { sortOrder: "asc" as const },
            ],
            take: 1,
            select: { url: true },
          },
        },
      },
    };
  }

  private serializeConversation(conversation: any, currentUserId: string) {
    const side = this.getConversationSide(conversation, currentUserId);
    const otherParticipant =
      side === "buyer"
        ? {
            type: "seller",
            id: conversation.seller.id,
            userId: conversation.seller.userId,
            name: conversation.seller.shopName,
            slug: conversation.seller.slug,
            avatarUrl: conversation.seller.avatarUrl,
            lastSeenAt: conversation.seller.user?.lastSeenAt,
          }
        : {
            type: "buyer",
            id: conversation.buyer.id,
            name:
              conversation.buyer.fullName ??
              conversation.buyer.username ??
              conversation.buyer.email,
            avatarUrl: conversation.buyer.avatarUrl,
            lastSeenAt: conversation.buyer.lastSeenAt,
          };

    return {
      id: conversation.id,
      buyerId: conversation.buyerId,
      sellerId: conversation.sellerId,
      productId: conversation.productId,
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt,
      unreadCount:
        side === "buyer"
          ? conversation.buyerUnreadCount
          : conversation.sellerUnreadCount,
      buyerUnreadCount: conversation.buyerUnreadCount,
      sellerUnreadCount: conversation.sellerUnreadCount,
      isLocked: conversation.isLocked,
      lockedAt: conversation.lockedAt,
      lockReason: conversation.lockReason,
      currentUserSide: side,
      product: {
        id: conversation.product.id,
        title: conversation.product.title,
        slug: conversation.product.slug,
        status: conversation.product.status,
        price: Number(conversation.product.price),
        thumbnailUrl: conversation.product.images?.[0]?.url ?? null,
      },
      buyer: conversation.buyer,
      seller: {
        id: conversation.seller.id,
        userId: conversation.seller.userId,
        shopName: conversation.seller.shopName,
        slug: conversation.seller.slug,
        avatarUrl: conversation.seller.avatarUrl,
      },
      otherParticipant,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  private serializeMessage(message: any, conversation: any) {
    const receiverId =
      message.senderId === conversation.buyerId
        ? conversation.seller.userId
        : conversation.buyerId;
    const isRevoked = Boolean(message.isRevoked);
    const images = isRevoked ? [] : this.serializeMessageImages(message);
    const primaryImage = images[0];

    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      receiverId,
      buyerId: conversation.buyerId,
      sellerId: conversation.sellerId,
      sellerUserId: conversation.seller.userId,
      type: message.type,
      text: isRevoked ? null : message.content,
      content: isRevoked ? null : message.content,
      image: primaryImage?.url ?? null,
      imageUrl: primaryImage?.url ?? null,
      images,
      isRead: message.isRead,
      readAt: message.readAt,
      isPinned: message.isPinned,
      pinnedAt: message.pinnedAt,
      pinnedBy: message.pinnedBy,
      isRevoked,
      revokedAt: message.revokedAt,
      revokedBy: message.revokedBy,
      sender: message.sender,
      createdAt: message.createdAt,
    };
  }

  private serializeMessageImages(message: any) {
    if (Array.isArray(message.imageMeta) && message.imageMeta.length > 0) {
      return message.imageMeta
        .filter((image: any) => image?.url)
        .map((image: any) => ({
          url: image.url,
          mimeType: image.mimeType ?? null,
          size: image.size ?? null,
        }));
    }

    if (!message.imageUrl) return [];

    return [
      {
        url: message.imageUrl,
        mimeType: message.imageMimeType ?? null,
        size: message.imageSize ?? null,
      },
    ];
  }

  private serializeQuickReply(item: any) {
    return {
      id: item.id,
      sellerId: item.sellerId,
      title: item.title,
      content: item.content,
      sortOrder: item.sortOrder,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private pagination(total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  private validateImages(files: any[]) {
    if (files.length > MAX_CHAT_IMAGES) {
      throw new BadRequestException(
        `Chỉ được gửi tối đa ${MAX_CHAT_IMAGES} ảnh trong một tin nhắn.`,
      );
    }

    for (const file of files) {
      if (!CHAT_IMAGE_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException(
          "Ảnh tin nhắn chỉ hỗ trợ JPG, PNG hoặc WEBP.",
        );
      }

      if (file.size > MAX_CHAT_IMAGE_BYTES) {
        throw new BadRequestException(
          "Ảnh tin nhắn không được vượt quá 5MB mỗi ảnh.",
        );
      }
    }
  }

  private async uploadChatImages(files: any[], conversationId: string) {
    if (files.length === 0) return [];

    const uploaded: Array<StoredChatImage | undefined> = new Array(
      files.length,
    );
    let nextIndex = 0;
    let firstError: unknown;

    const uploadOne = async () => {
      while (!firstError) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= files.length) return;

        try {
          uploaded[index] = await this.storageService.uploadPublicImage(
            files[index],
            {
              keyPrefix: `chat/conversations/${conversationId}`,
              allowedExts: CHAT_IMAGE_EXTENSIONS,
              allowedMimeTypes: CHAT_IMAGE_MIME_TYPES,
              maxSizeBytes: MAX_CHAT_IMAGE_BYTES,
            },
          );
        } catch (error) {
          firstError = error;
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(CHAT_IMAGE_UPLOAD_CONCURRENCY, files.length) },
      () => uploadOne(),
    );

    await Promise.all(workers);

    const storedImages = uploaded.filter((image): image is StoredChatImage =>
      Boolean(image),
    );

    if (firstError) {
      await this.cleanupStoredImages(
        storedImages,
        "chat_image_upload_failed",
        conversationId,
      );
      throw firstError;
    }

    return storedImages;
  }

  private async cleanupStoredImages(
    images: StoredChatImage[],
    reason = "chat_message_db_persistence_failed",
    entityId?: string,
  ) {
    await Promise.all(
      images.map(async (image) => {
        if (this.storageCleanupService) {
          await this.storageCleanupService.safeDeleteObject({
            bucket: image.bucket,
            key: image.key,
            entityType: "chat_message",
            entityId,
            reason,
          });
          return;
        }

        try {
          await this.storageService.deleteObject(image.bucket, image.key);
        } catch (error) {
          this.logger.error(
            JSON.stringify({
              event: "r2_cleanup_failed",
              bucket: image.bucket,
              key: image.key,
              entityType: "chat_message",
              entityId: entityId ?? null,
              reason,
              attempt: 1,
              error: error instanceof Error ? error.message : "unknown error",
            }),
          );
        }
      }),
    );
  }

  private storedImagesFromMessage(message: any): StoredChatImage[] {
    const candidates = Array.isArray(message.imageMeta)
      ? message.imageMeta
      : message.imageBucket && message.imageKey
        ? [
            {
              url: message.imageUrl ?? undefined,
              bucket: message.imageBucket,
              key: message.imageKey,
              mimeType: message.imageMimeType,
              size: message.imageSize,
            },
          ]
        : [];
    const unique = new Map<string, StoredChatImage>();

    for (const image of candidates) {
      if (
        !image ||
        typeof image.bucket !== "string" ||
        !image.bucket ||
        typeof image.key !== "string" ||
        !image.key
      ) {
        continue;
      }
      const identity = `${image.bucket}\u0000${image.key}`;
      unique.set(identity, {
        url: typeof image.url === "string" ? image.url : undefined,
        bucket: image.bucket,
        key: image.key,
        mimeType:
          typeof image.mimeType === "string"
            ? image.mimeType
            : "application/octet-stream",
        size: Number.isFinite(image.size) ? Number(image.size) : 0,
      });
    }

    return Array.from(unique.values());
  }

  private validateQuickReplyContent(title: string, content: string) {
    if (this.containsBlockedContact(`${title}\n${content}`)) {
      throw new BadRequestException(BLOCKED_QUICK_REPLY_MESSAGE);
    }
  }

  private containsBlockedContact(content: string) {
    const normalized = content
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\b(cham|dot)\b/g, ".")
      .replace(/\b(a cong|at)\b/g, "@");
    const compact = normalized.replace(/[^a-z0-9@.+]/g, "");
    const digitsOnly = normalized.replace(/\D/g, "");
    const patterns = [
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
      /(?:\+?84|0)(?:[\s.-]?\d){8,10}\b/,
      /\b(?:https?:\/\/|www\.)\S+/i,
      /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|io|dev|xyz|store|shop|me|co|info|biz|app|site|online|tech|cloud)\b/i,
      /\b(?:facebook|fb\.me|messenger|zalo|telegram|discord|skype|whatsapp|instagram|tiktok|linkedin|github)\b/i,
      /\b(?:m\.me|wa\.me|t\.me|bit\.ly|tinyurl|linktr\.ee)\b/i,
    ];
    const compactPatterns = [
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
      /(?:https?:\/\/|www\.)/i,
      /[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|vn|net|org|io|dev|xyz|store|shop|me|co|info|biz|app|site|online|tech|cloud)/i,
      /(?:facebook|fb\.me|messenger|zalo|telegram|discord|skype|whatsapp|instagram|tiktok|linkedin|github|mme|wame|tme|bitly|tinyurl|linktree)/i,
    ];

    const hasPhoneLikeNumber =
      digitsOnly.length >= 9 &&
      (digitsOnly.startsWith("0") || digitsOnly.startsWith("84"));

    return (
      hasPhoneLikeNumber ||
      patterns.some((pattern) => pattern.test(normalized)) ||
      compactPatterns.some((pattern) => pattern.test(compact))
    );
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId?: string,
    metadata?: unknown,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        metadata: metadata as any,
      },
    });
  }
}
