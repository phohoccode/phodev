import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { RoleName } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import {
  AdminMessengerConversationQueryDto,
  AdminMessengerMessageQueryDto,
  AdminMessengerReplyDto,
  MessengerPageSettingDto,
} from "./dto/admin-messenger.dto";
import { MessengerHandoffService } from "./messenger-handoff.service";
import { MessengerService } from "./messenger.service";

@ApiTags("Admin Messenger")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller("admin/messenger")
export class MessengerAdminController {
  constructor(
    private readonly handoff: MessengerHandoffService,
    private readonly messenger: MessengerService,
  ) {}

  @Get("conversations")
  list(
    @CurrentUser("id") adminId: string,
    @Query() query: AdminMessengerConversationQueryDto,
  ) {
    return this.handoff.listConversations(adminId, query);
  }

  @Get("conversations/:id")
  detail(
    @Param("id") id: string,
    @Query() query: AdminMessengerMessageQueryDto,
  ) {
    return this.handoff.getConversation(id, query);
  }

  @Post("conversations/:id/claim")
  claim(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.claimConversation(id, adminId);
  }

  @Post("conversations/:id/take-over")
  takeOver(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.takeOver(id, adminId);
  }

  @Post("conversations/:id/messages")
  reply(
    @CurrentUser("id") adminId: string,
    @Param("id") id: string,
    @Body() dto: AdminMessengerReplyDto,
  ) {
    return this.messenger.sendAdminMessage(id, adminId, dto);
  }

  @Post("conversations/:id/return-to-ai")
  returnToAi(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.returnToAi(id, adminId);
  }

  @Post("conversations/:id/pause")
  pause(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.pauseConversation(id, adminId);
  }

  @Post("conversations/:id/resume")
  resume(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.resumeConversation(id, adminId);
  }

  @Post("conversations/:id/close")
  close(@CurrentUser("id") adminId: string, @Param("id") id: string) {
    return this.handoff.closeConversation(id, adminId);
  }

  @Get("pages")
  pages() {
    return this.handoff.listPages();
  }

  @Patch("pages/:pageId")
  pageSetting(
    @CurrentUser("id") adminId: string,
    @Param("pageId") pageId: string,
    @Body() dto: MessengerPageSettingDto,
  ) {
    return this.handoff.setPagePaused(pageId, adminId, dto.paused, dto.reason);
  }
}
