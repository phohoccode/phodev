import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { Throttle } from "@nestjs/throttler";
import { MaintenanceScope, RoleName } from "@prisma/client";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { RolesGuard } from "../common/guards/roles.guard";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { ChatGateway } from "./chat.gateway";
import { ChatService } from "./chat.service";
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
import { SellerApprovalGuard } from "../seller/seller-approval.guard";

const CHAT_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const CHAT_IMAGE_MAX_SIZE_BYTES = 5 * 1024 * 1024;
const CHAT_MAX_IMAGES = 10;

@ApiTags("Chat")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("chat")
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Post("conversations")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @ApiOperation({ summary: "Create or get a product conversation" })
  createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.chatService.createConversation(user.id, dto);
  }

  @Get("conversations")
  @ApiOperation({ summary: "List current user's conversations" })
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListConversationsQueryDto,
  ) {
    return this.chatService.listConversations(user.id, query);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "Get current user's chat unread count" })
  getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.chatService.getUnreadSummary(user.id);
  }

  @Get("conversations/:conversationId/pinned")
  @ApiOperation({ summary: "Get all pinned messages in a conversation" })
  getPinnedMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param("conversationId") conversationId: string,
  ) {
    return this.chatService.getPinnedMessages(user.id, conversationId);
  }

  @Get("conversations/:conversationId")
  @ApiOperation({ summary: "Get conversation detail and paginated messages" })
  getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param("conversationId") conversationId: string,
    @Query() query: MessageQueryDto,
  ) {
    return this.chatService.getConversation(user.id, conversationId, query);
  }

  @Get("quick-replies")
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @ApiOperation({ summary: "List seller quick replies" })
  listQuickReplies(@CurrentUser() user: AuthenticatedUser) {
    return this.chatService.listQuickReplies(user.id);
  }

  @Post("quick-replies")
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: "Create a seller quick reply" })
  createQuickReply(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuickReplyDto,
  ) {
    return this.chatService.createQuickReply(user.id, dto);
  }

  @Patch("quick-replies/reorder")
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: "Reorder seller quick replies" })
  reorderQuickReplies(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReorderQuickRepliesDto,
  ) {
    return this.chatService.reorderQuickReplies(user.id, dto);
  }

  @Patch("quick-replies/:id")
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @ApiOperation({ summary: "Update a seller quick reply" })
  updateQuickReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateQuickReplyDto,
  ) {
    return this.chatService.updateQuickReply(user.id, id, dto);
  }

  @Delete("quick-replies/:id")
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: "Delete a seller quick reply" })
  deleteQuickReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.chatService.deleteQuickReply(user.id, id);
  }

  @Post("messages")
  @MaintenanceScopes(MaintenanceScope.CHAT, MaintenanceScope.UPLOADS)
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "image", maxCount: 1 },
        { name: "images", maxCount: CHAT_MAX_IMAGES },
      ],
      {
        limits: {
          fileSize: CHAT_IMAGE_MAX_SIZE_BYTES,
          files: CHAT_MAX_IMAGES,
        },
        fileFilter: (_request, file, callback) => {
          if (CHAT_IMAGE_MIME_TYPES.includes(file.mimetype)) {
            callback(null, true);
            return;
          }

          callback(
            new BadRequestException(
              "Ảnh tin nhắn chỉ hỗ trợ JPG, PNG hoặc WEBP.",
            ),
            false,
          );
        },
      },
    ),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["conversationId"],
      properties: {
        conversationId: { type: "string" },
        text: { type: "string" },
        image: { type: "string", format: "binary" },
        images: {
          type: "array",
          maxItems: CHAT_MAX_IMAGES,
          items: { type: "string", format: "binary" },
        },
      },
    },
  })
  @ApiOperation({
    summary: "Send a text message, image gallery message, or both",
  })
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendMessageDto,
    @UploadedFiles()
    files?: {
      image?: any[];
      images?: any[];
    },
  ) {
    const images = [...(files?.image ?? []), ...(files?.images ?? [])];
    const message = await this.chatService.sendMessage(user.id, dto, images);
    void this.chatGateway.emitMessageCreated(message);
    return message;
  }

  @Patch("messages/read")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @ApiOperation({ summary: "Mark conversation messages as read" })
  markAsRead(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReadMessagesDto,
  ) {
    return this.chatService.markAsRead(user.id, dto);
  }

  @Patch("messages/:messageId/revoke")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @ApiOperation({ summary: "Recall a message within 10 minutes" })
  async revokeMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("messageId") messageId: string,
  ) {
    const message = await this.chatService.revokeMessage(user.id, messageId);
    this.chatGateway.emitMessageRevoked({
      conversationId: message.conversationId,
      messageId: message.id,
      revokedAt: message.revokedAt,
      revokedBy: message.revokedBy,
      isLatestMessage: message.isLatestMessage,
    });
    return message;
  }

  @Patch("messages/:messageId/pin")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @ApiOperation({ summary: "Pin a message in the current conversation" })
  async pinMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("messageId") messageId: string,
  ) {
    const message = await this.chatService.pinMessage(user.id, messageId);
    this.chatGateway.emitMessagePinned({
      conversationId: message.conversationId,
      messageId: message.id,
      pinnedAt: message.pinnedAt,
      pinnedBy: message.pinnedBy,
    });
    return message;
  }

  @Patch("messages/:messageId/unpin")
  @MaintenanceScopes(MaintenanceScope.CHAT)
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @ApiOperation({ summary: "Unpin a message in the current conversation" })
  async unpinMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("messageId") messageId: string,
  ) {
    const message = await this.chatService.unpinMessage(user.id, messageId);
    this.chatGateway.emitMessageUnpinned({
      conversationId: message.conversationId,
      messageId: message.id,
      unpinnedBy: user.id,
    });
    return message;
  }

  @Post("report")
  @MaintenanceScopes(MaintenanceScope.CHAT, MaintenanceScope.REVIEWS_REPORTS)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @ApiOperation({ summary: "Report a conversation" })
  reportConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReportConversationDto,
  ) {
    return this.chatService.reportConversation(user.id, dto);
  }
}
