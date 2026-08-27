import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserNotificationPreferenceCategory } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { NotificationPreferenceService } from "./notification-preference.service";
import { UpdateNotificationPreferenceDto } from "./dto/update-notification-preference.dto";

@ApiTags("Notification preferences")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("notifications/preferences")
export class NotificationPreferenceController {
  constructor(private readonly preferences: NotificationPreferenceService) {}
  @Get()
  get(@CurrentUser("id") userId: string) {
    return this.preferences.getEffectivePreferences(userId);
  }
  @Patch(":category")
  update(
    @CurrentUser("id") userId: string,
    @Param("category", new ParseEnumPipe(UserNotificationPreferenceCategory))
    category: UserNotificationPreferenceCategory,
    @Body() dto: UpdateNotificationPreferenceDto,
  ) {
    return this.preferences.updatePreference(
      userId,
      category,
      dto.emailEnabled,
    );
  }
}
