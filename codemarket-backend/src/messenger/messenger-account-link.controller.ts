import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { ConfirmMessengerLinkDto } from "./dto/confirm-messenger-link.dto";
import { MessengerAccountLinkService } from "./messenger-account-link.service";

@ApiTags("Messenger account linking")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("messenger/account-link")
export class MessengerAccountLinkController {
  constructor(private readonly links: MessengerAccountLinkService) {}

  @Post("confirm")
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: "Confirm a one-time Messenger account link" })
  confirm(
    @CurrentUser("id") userId: string,
    @Body() dto: ConfirmMessengerLinkDto,
  ) {
    return this.links.confirm(dto.token, userId);
  }

  @Get("connections")
  list(@CurrentUser("id") userId: string) {
    return this.links.listForUser(userId);
  }

  @Delete("connections/:conversationId")
  unlink(
    @CurrentUser("id") userId: string,
    @Param("conversationId") conversationId: string,
  ) {
    return this.links.unlink(userId, conversationId);
  }
}
