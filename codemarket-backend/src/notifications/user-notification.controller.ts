import { Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { UserNotificationQueryDto } from "./dto/user-notification-query.dto";
import { UserNotificationService } from "./user-notification.service";

@ApiTags("Notifications")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("notifications")
export class UserNotificationController {
  constructor(private readonly notifications: UserNotificationService) {}

  @Get()
  @ApiOperation({ summary: "List notifications for the current user" })
  list(@CurrentUser("id") userId: string, @Query() query: UserNotificationQueryDto) {
    return this.notifications.listForUser(userId, query);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "Get unread notification count" })
  unreadCount(@CurrentUser("id") userId: string) {
    return this.notifications.getUnreadCount(userId).then((count) => ({ count }));
  }

  @Patch(":id/read")
  @ApiOperation({ summary: "Mark a notification as read" })
  markRead(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.notifications.markAsRead(userId, id);
  }

  @Post("read-all")
  @ApiOperation({ summary: "Mark all current-user notifications as read" })
  markAllRead(@CurrentUser("id") userId: string) {
    return this.notifications.markAllAsRead(userId);
  }
}
